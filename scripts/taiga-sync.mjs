#!/usr/bin/env node
// Taiga synchronization primitives for SDD work items.
//
// This is the only integration layer allowed by docs/gobernanza.md R-9. It exposes
// idempotent primitives; the `dcs-taiga` skill decides what to create and when.
//
//   node scripts/taiga-sync.mjs project
//   node scripts/taiga-sync.mjs list --spec SPEC-001
//   node scripts/taiga-sync.mjs story --spec SPEC-001 --key CA-1 \
//       --subject "..." [--description "..."] [--description-file path] \
//       [--status "New"] [--dry-run]
//   node scripts/taiga-sync.mjs task --spec SPEC-001 --key TASK-001 \
//       --story-ref 12 --subject "..." [--dry-run]
//   node scripts/taiga-sync.mjs issue --spec SPEC-001 --key ISSUE-1 \
//       --subject "..." [--dry-run]
//   node scripts/taiga-sync.mjs status --spec SPEC-001 --key TASK-001 \
//       --status "In progress" [--dry-run]
//   node scripts/taiga-sync.mjs assign --spec SPEC-001 --key TASK-001 [--dry-run]
//   node scripts/taiga-sync.mjs assign --spec SPEC-001 --all [--dry-run]
//   node scripts/taiga-sync.mjs delete --spec SPEC-001 --key CA-1
//   node scripts/taiga-sync.mjs state
//   node scripts/taiga-sync.mjs verify [--keep]
//
// Creation (story, task, issue) assigns the item to TAIGA_USER. `assign` fixes
// the assignee of already published items: it is the only mass command, because
// assigning is idempotent and reversible. Every write sends the `version` read
// just before it (Taiga uses optimistic locking) and is confirmed by re-reading.
//
// State lives in .taiga/state.json and maps "<SPEC>/<KEY>" to the Taiga item,
// so re-running a command never creates duplicates.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const TIMEOUT_MS = 10_000;
const STATE_PATH = resolve(process.cwd(), ".taiga/state.json");

const KINDS = {
  story: { path: "/userstories", statusPath: "/userstory-statuses" },
  task: { path: "/tasks", statusPath: "/task-statuses" },
  issue: { path: "/issues", statusPath: "/issue-statuses" },
};

function usage() {
  console.log(`Usage: pnpm taiga:sync <command> [options]

Commands:
  project                      Show the resolved project and its statuses.
  state                        Print the local state file.
  list --spec <SPEC>           List work items tagged for a specification.
  story --spec <SPEC> --key <KEY> --subject <text> [...]
  task  --spec <SPEC> --key <KEY> --story-ref <ref> --subject <text> [...]
  issue --spec <SPEC> --key <KEY> --subject <text> [...]
  status --spec <SPEC> --key <KEY> --status <name> [--dry-run]
                               Move an already published item to a new status.
  assign --spec <SPEC> --key <KEY> [--dry-run]
  assign --spec <SPEC> --all [--dry-run]
                               Assign a published item (or every tracked story,
                               task and issue of the spec) to TAIGA_USER.
  delete --spec <SPEC> --key <KEY>
  verify [--keep]              End-to-end connection check (health, login,
                               create + verify a user story, then delete it).

Options:
  --description <text>         Item description.
  --description-file <path>    Read the description from a file.
  --status <name>              Status name. On creation it defaults to the
                               project default; on status it is required.
  --all                        assign only: cover every tracked story, task and
                               issue of --spec instead of a single --key.
  --dry-run                    Print the request without writing to Taiga.
  --keep                       verify only: keep the test story instead of
                               deleting it, and track it in the local state.

Creation assigns new stories, tasks and issues to TAIGA_USER.

Environment: TAIGA_URL, TAIGA_PROJECT, TAIGA_USER, TAIGA_PASS, TAIGA_TOKEN`);
}

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function step(index, total, message) {
  console.log(`[${index}/${total}] ${message}`);
}

function mask(token) {
  if (typeof token !== "string" || token.length < 8) return "<empty>";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

function truncate(value, max = 300) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text.length <= max) return text;
  return `${text.slice(0, max)}...`;
}

function parseArgs(argv) {
  const options = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "-h") {
      options.help = true;
      continue;
    }
    if (!token.startsWith("--")) {
      options._.push(token);
      continue;
    }
    const [name, inline] = token.slice(2).split("=", 2);
    if (inline !== undefined) {
      options[name] = inline;
      continue;
    }
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      options[name] = true;
      continue;
    }
    options[name] = next;
    index += 1;
  }
  return options;
}

function require_(options, name) {
  const value = options[name];
  if (typeof value !== "string" || value.length === 0) {
    fail(`missing required option --${name}`);
  }
  return value;
}

function config() {
  const baseUrl = (process.env.TAIGA_URL || "").trim().replace(/\/+$/, "");
  const project = (process.env.TAIGA_PROJECT || "").trim();
  const token = process.env.TAIGA_TOKEN?.trim() || "";
  const username = process.env.TAIGA_USER?.trim() || "";
  const password = process.env.TAIGA_PASS || "";
  if (!baseUrl || !project) {
    fail("missing configuration: set TAIGA_URL and TAIGA_PROJECT in .env.");
  }
  if (!token && (!username || !password)) {
    fail("missing credentials: set TAIGA_USER and TAIGA_PASS, or TAIGA_TOKEN.");
  }
  return { baseUrl, project, token, username, password };
}

async function request(client, method, path, body) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (client.token) headers.Authorization = `Bearer ${client.token}`;

  let response;
  try {
    response = await fetch(`${client.baseUrl}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    fail(`${method} ${path} did not respond: ${error.message}`);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, data, text };
}

async function authenticate(client) {
  if (client.token) return;
  const auth = await request(client, "POST", "/auth", {
    type: "normal",
    username: client.username,
    password: client.password,
  });
  if (auth.status !== 200 || !auth.data?.auth_token) {
    fail(`login failed with HTTP ${auth.status}: ${auth.text.slice(0, 200)}`);
  }
  client.token = auth.data.auth_token;
}

async function resolveProject(client) {
  const response = await request(
    client,
    "GET",
    `/projects/by_slug?slug=${encodeURIComponent(client.project)}`,
  );
  if (response.status !== 200 || !response.data?.id) {
    fail(`project "${client.project}" not found (HTTP ${response.status}).`);
  }
  return response.data;
}

// Taiga has no "current user id" in the session: resolve it once per run from
// TAIGA_USER. `/users/me` is the cheap path when the token belongs to that user;
// otherwise the project membership list is authoritative. Never guess the id.
async function resolveUserId(client, project, username) {
  const me = await request(client, "GET", "/users/me");
  if (
    me.status === 200 &&
    me.data?.id &&
    String(me.data.username).toLowerCase() === username.toLowerCase()
  ) {
    return me.data.id;
  }

  const response = await request(
    client,
    "GET",
    `/users?project=${project.id}`,
  );
  if (response.status !== 200 || !Array.isArray(response.data)) {
    fail(`could not read users of "${client.project}" (HTTP ${response.status}).`);
  }
  const match = response.data.find(
    (user) => String(user.username).toLowerCase() === username.toLowerCase(),
  );
  if (!match?.id) {
    fail(
      `user "${username}" from TAIGA_USER is not a member of ` +
        `"${client.project}"; refusing to write an assignee.`,
    );
  }
  return match.id;
}

async function statusList(client, project, kind) {
  const { statusPath } = KINDS[kind];
  const response = await request(
    client,
    "GET",
    `${statusPath}?project=${project.id}`,
  );
  if (response.status !== 200 || !Array.isArray(response.data)) {
    fail(`could not read ${kind} statuses (HTTP ${response.status}).`);
  }
  return response.data;
}

function findStatus(statuses, kind, wanted) {
  const match = statuses.find(
    (status) => status.name.toLowerCase() === String(wanted).toLowerCase(),
  );
  if (!match) {
    const available = statuses.map((status) => `"${status.name}"`).join(", ");
    fail(`unknown ${kind} status "${wanted}". Available: ${available || "(none)"}`);
  }
  return match;
}

async function statusId(client, project, kind, wanted) {
  const statuses = await statusList(client, project, kind);
  if (wanted) return findStatus(statuses, kind, wanted).id;
  if (kind === "story") return project.default_us_status;
  if (kind === "task") return project.default_task_status;
  return project.default_issue_status;
}

async function readState() {
  try {
    return JSON.parse(await readFile(STATE_PATH, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    fail(`invalid state file ${STATE_PATH}: ${error.message}`);
  }
}

async function writeState(state) {
  await mkdir(dirname(STATE_PATH), { recursive: true });
  await writeFile(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function stateKey(spec, key) {
  return `${spec}/${key}`;
}

async function description(options) {
  if (options["description-file"]) {
    return readFile(resolve(process.cwd(), options["description-file"]), "utf8");
  }
  return typeof options.description === "string" ? options.description : "";
}

function createBody(
  kind,
  project,
  status,
  subject,
  text,
  spec,
  key,
  extra,
  assignedTo,
) {
  const tags = ["sdd", `spec:${spec}`, `key:${key}`];
  if (kind === "task") {
    return {
      project: project.id,
      status,
      subject,
      description: text,
      tags,
      assigned_to: assignedTo,
      ...extra,
    };
  }
  return {
    project: project.id,
    status,
    subject,
    description: text,
    tags,
    assigned_to: assignedTo,
  };
}

async function createItem(
  client,
  project,
  kind,
  spec,
  key,
  options,
  extra,
  assignedTo,
) {
  const subject = require_(options, "subject");
  const status = await statusId(client, project, kind, options.status);
  const text = await description(options);
  const body = createBody(
    kind,
    project,
    status,
    subject,
    text,
    spec,
    key,
    extra,
    assignedTo,
  );

  if (options["dry-run"]) {
    console.log(JSON.stringify({ method: "POST", path: `/api/v1${KINDS[kind].path}`, body }, null, 2));
    return null;
  }

  const response = await request(client, "POST", KINDS[kind].path, body);
  if (response.status !== 201 || !response.data?.id) {
    fail(`create failed with HTTP ${response.status}: ${response.text.slice(0, 300)}`);
  }
  if (response.data.subject !== subject) {
    fail("create verification failed: subject does not match.");
  }

  const state = await readState();
  state[stateKey(spec, key)] = {
    type: kind,
    id: response.data.id,
    ref: response.data.ref ?? null,
    subject,
    updatedAt: new Date().toISOString(),
  };
  await writeState(state);
  return response.data;
}

async function storyRefToId(client, project, ref) {
  const response = await request(
    client,
    "GET",
    `/userstories/by_ref?ref=${encodeURIComponent(ref)}&project=${project.id}`,
  );
  if (response.status !== 200 || !response.data?.id) {
    fail(`user story ref #${ref} not found (HTTP ${response.status}).`);
  }
  return response.data.id;
}

function statusSummary(statuses) {
  return Array.isArray(statuses)
    ? statuses.map((status) => ({
        id: status.id,
        name: status.name,
        is_closed: status.is_closed,
      }))
    : [];
}

async function commandProject(client) {
  await authenticate(client);
  const project = await resolveProject(client);
  const [stories, tasks, issues] = await Promise.all([
    request(client, "GET", `/userstory-statuses?project=${project.id}`),
    request(client, "GET", `/task-statuses?project=${project.id}`),
    request(client, "GET", `/issue-statuses?project=${project.id}`),
  ]);
  console.log(
    JSON.stringify(
      {
        id: project.id,
        slug: project.slug,
        name: project.name,
        backlog: project.is_backlog_activated,
        kanban: project.is_kanban_activated,
        epics: project.is_epics_activated,
        default_us_status: project.default_us_status,
        statuses: Array.isArray(stories.data)
          ? stories.data.map((status) => ({ id: status.id, name: status.name }))
          : [],
        task_statuses: statusSummary(tasks.data),
        issue_statuses: statusSummary(issues.data),
      },
      null,
      2,
    ),
  );
}

async function commandList(client, options) {
  const spec = require_(options, "spec");
  const state = await readState();
  const items = Object.entries(state)
    .filter(([key]) => key.startsWith(`${spec}/`))
    .map(([key, value]) => ({ key, ...value }));
  if (items.length === 0) {
    console.log(`No tracked work items for ${spec}.`);
    return;
  }
  for (const item of items) {
    console.log(`${item.key}\t${item.type}\t#${item.ref ?? item.id}\t${item.subject}`);
  }
}

async function commandCreate(client, kind, options) {
  const spec = require_(options, "spec");
  const key = require_(options, "key");
  await authenticate(client);
  const project = await resolveProject(client);

  const state = await readState();
  const existing = state[stateKey(spec, key)];
  if (existing) {
    const response = await request(
      client,
      "GET",
      `${KINDS[kind].path}/${existing.id}`,
    );
    if (response.status === 200) {
      console.log(`${stateKey(spec, key)} already exists as #${existing.ref ?? existing.id}.`);
      return;
    }
    delete state[stateKey(spec, key)];
    await writeState(state);
  }

  let extra;
  if (kind === "task") {
    const ref = require_(options, "story-ref");
    extra = { user_story: await storyRefToId(client, project, ref) };
  }

  const assignedTo = await resolveUserId(client, project, client.username);
  const created = await createItem(
    client,
    project,
    kind,
    spec,
    key,
    options,
    extra,
    assignedTo,
  );
  if (created) {
    console.log(
      `${stateKey(spec, key)} created as ${kind} #${created.ref ?? created.id} (id ${created.id}).`,
    );
  }
}

async function commandDelete(client, options) {
  const spec = require_(options, "spec");
  const key = require_(options, "key");
  const state = await readState();
  const entry = state[stateKey(spec, key)];
  if (!entry) fail(`${stateKey(spec, key)} is not tracked.`);

  await authenticate(client);
  const response = await request(client, "DELETE", `${KINDS[entry.type].path}/${entry.id}`);
  if (response.status !== 204) {
    fail(`delete failed with HTTP ${response.status}: ${response.text.slice(0, 200)}`);
  }
  delete state[stateKey(spec, key)];
  await writeState(state);
  console.log(`${stateKey(spec, key)} deleted (#${entry.ref ?? entry.id}).`);
}

async function commandStatus(client, options) {
  const spec = require_(options, "spec");
  const key = require_(options, "key");
  const wanted = require_(options, "status");

  const state = await readState();
  const entry = state[stateKey(spec, key)];
  if (!entry) {
    fail(
      `${stateKey(spec, key)} is not tracked in ${STATE_PATH}; create it first. ` +
        "Status changes never guess an item from a ref.",
    );
  }
  const kind = entry.type;
  if (!KINDS[kind]) fail(`${stateKey(spec, key)} has unknown type "${kind}".`);

  await authenticate(client);
  const project = await resolveProject(client);
  const statuses = await statusList(client, project, kind);
  const target = findStatus(statuses, kind, wanted);

  const path = `${KINDS[kind].path}/${entry.id}`;
  const current = await request(client, "GET", path);
  if (current.status !== 200) {
    fail(
      `GET ${path} returned HTTP ${current.status} for ${stateKey(spec, key)} ` +
        `(#${entry.ref ?? entry.id}): the item may have been deleted outside this script.`,
    );
  }
  const previousId = current.data?.status;
  const previous = statuses.find((status) => status.id === previousId);
  const previousName = previous ? previous.name : String(previousId);

  // Taiga uses optimistic locking: PATCH requires the version read above as a
  // witness. Never invent or bump it locally.
  const version = current.data?.version;
  if (version === undefined || version === null) {
    fail(
      `GET ${path} did not return a version for ${stateKey(spec, key)} ` +
        `(#${entry.ref ?? entry.id}); refusing to PATCH without a version.`,
    );
  }

  const body = { status: target.id, version };
  if (options["dry-run"]) {
    console.log(JSON.stringify({ method: "PATCH", path: `/api/v1${path}`, body }, null, 2));
    return;
  }

  const patched = await request(client, "PATCH", path, body);
  if (patched.status === 409) {
    fail(
      `version conflict on ${stateKey(spec, key)} (#${entry.ref ?? entry.id}): ` +
        "the item changed between the read and the write. Re-read and retry manually.",
    );
  }
  if (patched.status !== 200) {
    fail(`PATCH ${path} failed with HTTP ${patched.status}: ${truncate(patched.text)}`);
  }

  // A 200 on PATCH does not prove the status changed; read it back.
  const verified = await request(client, "GET", path);
  if (verified.status !== 200) {
    fail(`verification GET ${path} returned HTTP ${verified.status}: ${truncate(verified.text)}`);
  }
  if (verified.data?.status !== target.id) {
    fail(
      `status verification failed for ${stateKey(spec, key)}: expected ${target.id} ` +
        `("${target.name}"), got ${verified.data?.status}.`,
    );
  }

  state[stateKey(spec, key)] = {
    ...entry,
    updatedAt: new Date().toISOString(),
  };
  await writeState(state);
  console.log(
    `${stateKey(spec, key)} (#${entry.ref ?? entry.id}): ${previousName} → ${target.name}`,
  );

  // Context for tasks only: the parent story tells whether the status makes
  // sense in the board. A failure here is informational, not a command failure.
  if (kind === "task") {
    console.log(
      verified.data?.user_story
        ? await parentStoryLine(client, project, verified.data.user_story)
        : "    parent story: none",
    );
  }
}

// Best-effort description of a task's parent story, for `status`. It never
// throws a command failure: the status change is already verified by then.
async function parentStoryLine(client, project, storyId) {
  const story = await request(client, "GET", `/userstories/${storyId}`);
  if (story.status !== 200 || !story.data?.id) {
    return `    parent story #${storyId} could not be read (HTTP ${story.status})`;
  }
  const statuses = await request(
    client,
    "GET",
    `/userstory-statuses?project=${project.id}`,
  );
  const list = Array.isArray(statuses.data) ? statuses.data : [];
  const match = list.find((status) => status.id === story.data.status);
  const name = match ? match.name : String(story.data.status);
  const ref = story.data.ref ?? storyId;
  return `    parent story #${ref} "${truncate(story.data.subject ?? "", 60)}" → ${name}`;
}

const ASSIGNABLE = new Set(["story", "task", "issue"]);

// Assign one tracked item. Returns a result instead of failing, so `--all` can
// keep going and report every failure with its ref.
async function assignOne(client, project, userId, spec, key, entry, options) {
  const path = `${KINDS[entry.type].path}/${entry.id}`;
  const label = `#${entry.ref ?? entry.id}`;

  const current = await request(client, "GET", path);
  if (current.status !== 200) {
    return { status: "failed", label, reason: `GET ${path} returned HTTP ${current.status}` };
  }
  if (current.data?.assigned_to === userId) {
    return { status: "unchanged", label };
  }

  // Optimistic locking: the version read above is the witness for the PATCH.
  const version = current.data?.version;
  if (version === undefined || version === null) {
    return {
      status: "failed",
      label,
      reason: `GET ${path} did not return a version; refusing to PATCH`,
    };
  }

  const body = { assigned_to: userId, version };
  if (options["dry-run"]) {
    console.log(
      `${stateKey(spec, key)} ${label} ${JSON.stringify({ method: "PATCH", path: `/api/v1${path}`, body })}`,
    );
    return { status: "assigned", label };
  }

  const patched = await request(client, "PATCH", path, body);
  if (patched.status === 409) {
    return {
      status: "failed",
      label,
      reason: "version conflict: the item changed between the read and the write",
    };
  }
  if (patched.status !== 200) {
    return {
      status: "failed",
      label,
      reason: `PATCH ${path} returned HTTP ${patched.status}: ${truncate(patched.text, 120)}`,
    };
  }

  // A 200 on PATCH does not prove the assignee changed; read it back.
  const verified = await request(client, "GET", path);
  if (verified.status !== 200) {
    return {
      status: "failed",
      label,
      reason: `verification GET ${path} returned HTTP ${verified.status}`,
    };
  }
  if (verified.data?.assigned_to !== userId) {
    return {
      status: "failed",
      label,
      reason: `expected assigned_to=${userId}, got ${verified.data?.assigned_to}`,
    };
  }
  return { status: "assigned", label };
}

async function commandAssign(client, options) {
  const spec = require_(options, "spec");
  const all = options.all === true;
  const key = typeof options.key === "string" ? options.key : null;
  if (!all && !key) {
    fail("assign needs --key <KEY>, or --all to cover every tracked item of --spec.");
  }

  const state = await readState();
  let targets;
  if (all) {
    targets = Object.entries(state).filter(
      ([name, entry]) => name.startsWith(`${spec}/`) && ASSIGNABLE.has(entry.type),
    );
    if (targets.length === 0) {
      console.log(`No tracked story, task or issue for ${spec}.`);
      return;
    }
  } else {
    const entry = state[stateKey(spec, key)];
    if (!entry) {
      fail(
        `${stateKey(spec, key)} is not tracked in ${STATE_PATH}; create it first. ` +
          "Assigning never guesses an item from a ref.",
      );
    }
    if (!ASSIGNABLE.has(entry.type)) {
      fail(`${stateKey(spec, key)} has type "${entry.type}", which is not assignable.`);
    }
    targets = [[stateKey(spec, key), entry]];
  }

  await authenticate(client);
  const project = await resolveProject(client);
  const userId = await resolveUserId(client, project, client.username);

  const totals = { assigned: 0, unchanged: 0, failed: 0 };
  const failures = [];
  for (const [name, entry] of targets) {
    const [specName, itemKey] = name.split("/");
    const result = await assignOne(
      client,
      project,
      userId,
      specName,
      itemKey,
      entry,
      options,
    );
    totals[result.status] += 1;
    if (result.status === "failed") {
      failures.push(`${name} ${result.label}: ${result.reason}`);
      console.log(`${name} ${result.label}: failed — ${result.reason}`);
      continue;
    }
    console.log(
      `${name} ${result.label}: ${
        options["dry-run"]
          ? `would assign → ${client.username} (id ${userId})`
          : result.status === "assigned"
            ? `assigned → ${client.username} (id ${userId})`
            : `already assigned to ${client.username} (id ${userId})`
      }`,
    );
  }

  if (all && !options["dry-run"]) {
    console.log(
      `\nassigned ${totals.assigned}, unchanged ${totals.unchanged}, failed ${totals.failed}`,
    );
    if (failures.length > 0) {
      console.log("Failures:");
      for (const failure of failures) console.log(`  ${failure}`);
    }
  }
}

async function commandVerify(client, options) {
  const keep = options.keep === true;
  const total = 6;
  const key = stateKey("SMOKE", "CA-0");

  console.log(
    `Taiga verify against ${client.baseUrl} (project "${client.project}")`,
  );

  step(1, total, "health check");
  const health = await request(client, "GET", "/");
  if (health.status !== 200) {
    fail(`GET /api/v1/ returned HTTP ${health.status}: ${truncate(health.text)}`);
  }
  console.log(`    HTTP ${health.status}`);

  step(
    2,
    total,
    client.token
      ? `auth via TAIGA_TOKEN ${mask(client.token)}`
      : `login as "${client.username}"`,
  );
  await authenticate(client);
  console.log(`    token=${mask(client.token)}`);

  step(3, total, `resolve project "${client.project}"`);
  const project = await resolveProject(client);
  // A project works in one of two modes: Scrum (backlog) or Kanban. Either one
  // is a healthy configuration, so require at least one instead of the backlog.
  const backlog = project.is_backlog_activated === true;
  const kanban = project.is_kanban_activated === true;
  if (!backlog && !kanban) {
    fail(
      `project "${client.project}" has no working mode active: both the backlog ` +
        "(Scrum) and the kanban are disabled.",
    );
  }
  const mode = [backlog ? "backlog" : null, kanban ? "kanban" : null]
    .filter(Boolean)
    .join("+");
  console.log(
    `    id=${project.id} mode=${mode} (backlog=${backlog ? "on" : "off"}) ` +
      `default_us_status=${project.default_us_status}`,
  );

  step(4, total, "create user story");
  const state = await readState();
  const existing = state[key];
  if (existing) {
    const response = await request(client, "GET", `/userstories/${existing.id}`);
    if (response.status === 200) {
      const cleaned = await request(
        client,
        "DELETE",
        `/userstories/${existing.id}`,
      );
      if (cleaned.status !== 204) {
        fail(
          `leftover cleanup failed with HTTP ${cleaned.status}: ${truncate(cleaned.text)}`,
        );
      }
    }
    delete state[key];
    await writeState(state);
    console.log(`    removed leftover test story #${existing.ref ?? existing.id}`);
  }

  const subject = `Connection test ${new Date().toISOString()}`;
  const created = await request(client, "POST", "/userstories", {
    project: project.id,
    status: project.default_us_status,
    subject,
    description: "Taiga verify test created by scripts/taiga-sync.mjs verify.",
    tags: ["smoke-test"],
  });
  if (created.status !== 201 || !created.data?.id) {
    fail(
      `create failed with HTTP ${created.status}: ${truncate(created.text)}`,
    );
  }
  const storyId = created.data.id;
  const storyRef = created.data.ref;
  console.log(`    HTTP ${created.status} id=${storyId} ref=#${storyRef}`);

  step(5, total, "verify user story is not assigned to a milestone");
  const fetched = await request(client, "GET", `/userstories/${storyId}`);
  if (fetched.status !== 200) {
    fail(
      `GET /userstories/${storyId} returned HTTP ${fetched.status}: ${truncate(fetched.text)}`,
    );
  }
  if (fetched.data?.subject !== subject) {
    fail("verification failed: subject does not match the created story.");
  }
  if (fetched.data?.project !== project.id) {
    fail("verification failed: story belongs to a different project.");
  }
  if (fetched.data?.milestone !== null) {
    fail("verification failed: the story is assigned to a milestone.");
  }
  console.log(
    `    HTTP ${fetched.status} status=${fetched.data.status} milestone=${fetched.data.milestone}`,
  );

  if (keep) {
    step(6, total, "keep user story");
    state[key] = {
      type: "story",
      id: storyId,
      ref: storyRef ?? null,
      subject,
      updatedAt: new Date().toISOString(),
    };
    await writeState(state);
    console.log(`    kept as #${storyRef ?? storyId} (tracked as ${key})`);
    console.log(`\nPASS: user story #${storyRef} created in "${client.project}".`);
    console.log(`Story URL: ${client.baseUrl}/project/${client.project}/us/${storyRef}`);
    return;
  }

  step(6, total, "delete user story");
  const deleted = await request(client, "DELETE", `/userstories/${storyId}`);
  if (deleted.status !== 204) {
    fail(`delete failed with HTTP ${deleted.status}: ${truncate(deleted.text)}`);
  }
  console.log(`    HTTP ${deleted.status}`);

  console.log(
    `\nPASS: user story #${storyRef} created and verified, then deleted.`,
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const options = parseArgs(rest);
  if (!command || command === "--help" || command === "-h" || options.help) {
    usage();
    return;
  }

  const client = config();

  switch (command) {
    case "project":
      await commandProject(client);
      return;
    case "state":
      console.log(JSON.stringify(await readState(), null, 2));
      return;
    case "list":
      await commandList(client, options);
      return;
    case "story":
      await commandCreate(client, "story", options);
      return;
    case "task":
      await commandCreate(client, "task", options);
      return;
    case "issue":
      await commandCreate(client, "issue", options);
      return;
    case "delete":
      await commandDelete(client, options);
      return;
    case "status":
      await commandStatus(client, options);
      return;
    case "assign":
      await commandAssign(client, options);
      return;
    case "verify":
      await commandVerify(client, options);
      return;
    default:
      fail(`unknown command "${command}". Run with --help.`);
  }
}

main().catch((error) => fail(error.stack || error.message));
