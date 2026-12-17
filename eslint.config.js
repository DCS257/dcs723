const tsParser = require("@typescript-eslint/parser");
const tsPlugin = require("@typescript-eslint/eslint-plugin");
const checkFile = require("eslint-plugin-check-file");

const languageOptions = {
  parser: tsParser,
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
    ecmaFeatures: {
      jsx: true
    }
  }
};

const plugins = {
  "@typescript-eslint": tsPlugin
};

const HTTP_AND_DB_PACKAGES = [
  "express",
  "express/*",
  "cors",
  "@scalar/*",
  "winston",
  "winston/*",
  "winston-*",
  "pg",
  "pg/*",
  "zod",
  "zod/*"
];

const INNER_RESTRICTED = [
  "**/application/**",
  "**/infrastructure/**",
  "**/interfaces/**",
  "**/composition/**"
];

const layerRule = (files, group) => ({
  files: [files],
  languageOptions: {
    parser: tsParser
  },
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group,
            message:
              "Violación de la regla de dependencias de Clean Architecture (ver ADR-0003)."
          }
        ]
      }
    ]
  }
});

const layerDependencyRules = [
  layerRule("apps/api/src/domain/**/*.ts", [
    ...INNER_RESTRICTED,
    ...HTTP_AND_DB_PACKAGES
  ]),
  layerRule("apps/api/src/application/**/*.ts", [
    "**/infrastructure/**",
    "**/interfaces/**",
    "**/composition/**",
    ...HTTP_AND_DB_PACKAGES
  ]),
  layerRule("apps/api/src/infrastructure/**/*.ts", [
    "**/interfaces/**",
    "**/composition/**",
    "express",
    "express/*",
    "cors",
    "@scalar/*"
  ]),
  layerRule("apps/api/src/interfaces/**/*.ts", [
    "**/infrastructure/**",
    "**/composition/**",
    "winston",
    "winston/*",
    "winston-*",
    "pg",
    "pg/*"
  ])
];

const rules = {
  "no-unused-vars": "off",

  "@typescript-eslint/no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_"
    }
  ],

  "@typescript-eslint/naming-convention": [
    "error",
    {
      selector: "default",
      format: ["camelCase"],
      leadingUnderscore: "allow"
    },
    {
      selector: "variable",
      format: ["camelCase", "PascalCase", "UPPER_CASE"],
      leadingUnderscore: "allow"
    },
    {
      selector: "function",
      format: ["camelCase", "PascalCase"]
    },
    {
      selector: "parameter",
      format: ["camelCase"],
      leadingUnderscore: "allow"
    },
    {
      selector: "import",
      format: null
    },
    {
      selector: "interface",
      format: ["PascalCase"],
      custom: {
        regex: "^(?!I[A-Z])[A-Za-z0-9]+$",
        match: true
      }
    },
    {
      selector: "typeLike",
      format: ["PascalCase"]
    },
    {
      selector: "class",
      format: ["PascalCase"],
      custom: {
        regex: "^(?!.*(Service|Manager|Helper|Util|Processor)$)[A-Za-z0-9]+$",
        match: true
      }
    },
    {
      selector: "enumMember",
      format: ["PascalCase", "UPPER_CASE"]
    },
    {
      selector: "objectLiteralProperty",
      format: null
    },
    {
      selector: "typeProperty",
      format: null
    }
  ]
};

module.exports = [
  {
    files: ["apps/api/src/**/*.{ts,tsx}", "apps/web/src/**/*.{ts,tsx}"],

    languageOptions: {
      ...languageOptions,
      globals: {
        console: "readonly",
        process: "readonly",
        window: "readonly",
        document: "readonly",
        fetch: "readonly"
      }
    },

    plugins,

    rules
  },
  {
    files: ["apps/e2e/**/*.ts"],

    languageOptions: {
      ...languageOptions,
      globals: {
        console: "readonly",
        process: "readonly"
      }
    },

    plugins,

    rules
  },
  {
    files: ["apps/api/tests/**/*.{ts,tsx}", "apps/web/tests/**/*.{ts,tsx}"],

    languageOptions: {
      ...languageOptions,
      globals: {
        console: "readonly",
        process: "readonly",
        window: "readonly",
        document: "readonly",
        fetch: "readonly",
        describe: "readonly",
        it: "readonly",
        expect: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
        vi: "readonly"
      }
    },

    plugins,

    rules
  },
  ...layerDependencyRules,
  {
    files: [
      "apps/**/*.{ts,tsx}",
      "scripts/**/*.cjs",
      "eslint.config.js"
    ],

    plugins: {
      "check-file": checkFile
    },

    rules: {
      "check-file/filename-naming-convention": [
        "error",
        {
          "**/main.tsx": "KEBAB_CASE",
          "**/!(main).tsx": "PASCAL_CASE",
          "**/*.ts": "KEBAB_CASE",
          "**/*.js": "KEBAB_CASE",
          "**/*.cjs": "KEBAB_CASE"
        },
        {
          ignoreMiddleExtensions: true
        }
      ],
      "check-file/folder-naming-convention": [
        "error",
        {
          "**/": "KEBAB_CASE"
        }
      ]
    }
  },
  {
    files: ["packages/database/migrations/**/*.js"],

    plugins: {
      "check-file": checkFile
    },

    rules: {
      "check-file/filename-naming-convention": [
        "error",
        {
          "packages/database/migrations/*.js": "+([0-9])_+([a-z0-9])_*"
        },
        {
          ignoreMiddleExtensions: true
        }
      ]
    }
  },
  {
    files: [
      "apps/**/*.{ts,tsx}",
      "packages/database/migrations/**/*.js",
      "scripts/**/*.cjs",
      "eslint.config.js"
    ],

    ignores: ["apps/api/src/index.ts"],

    plugins: {
      "check-file": checkFile
    },

    rules: {
      "check-file/no-index": ["error", { ignoreMiddleExtensions: true }]
    }
  }
];
