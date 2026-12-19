/**
 * Documento OpenAPI 3.2 de la API.
 * Fuente de verdad de los contratos expuestos (constitución §6.2).
 * Debe mantenerse sincronizado con packages/contracts/openapi.yaml y las rutas reales.
 */
export const openApiDocument = {
  "openapi": "3.2.0",
  "info": {
    "title": "dcs723 API",
    "version": "0.4.0",
    "description": "Contrato de la API REST de dcs723 (constitución §6.2).\nIncluye los endpoints públicos del Módulo de Registro (MOD-001 / SPEC-001):\nalta de cuenta y confirmación de correo.\n\nAmpliación Fase 3a (2026-12-17): idioma obligatorio `language` (`es`/`en`)\nen el alta (REQ-021, RB-7; CA-1, CA-22) y código estable `code` en cada\ndetalle de error para traducción por `(error.code, detail.code)` (D-1).\n\nAmpliación Fase 3a de MOD-002 (2026-12-18): endpoints de autenticación\n(`/api/v1/auth/session`, `/api/v1/auth/login`, `/api/v1/auth/logout`),\nsesión opaca persistente sin caducidad servida en cookie `dcs_session`\n(`Secure`, `HttpOnly`, `SameSite=Lax`) y protección CSRF mediante cabecera\n`X-CSRF-Token`. El fallo de login es genérico (`401 LOGIN_FAILED`) y no\ndistingue el motivo. Ver `docs/architecture/MOD-002-login.md` y ADR\n0013–0018.\n\nLa documentación interactiva con Scalar se sirve en `/reference` y el\ncontrato JSON en `/openapi.json`; ambas rutas quedan **fuera** del prefijo\n`/api/v1`.\n"
  },
  "servers": [
    {
      "url": "/",
      "description": "Origen de la API. Las rutas versionadas están bajo /api/v1."
    }
  ],
  "tags": [
    {
      "name": "Registro",
      "description": "Alta de cuenta y confirmación de correo (MOD-001, SPEC-001)."
    },
    {
      "name": "Autenticación",
      "description": "Login, sesión y cierre de sesión (MOD-002, SPEC-002)."
    },
    {
      "name": "Salud",
      "description": "Comprobación del estado del servicio."
    },
    {
      "name": "Documentación",
      "description": "Contrato OpenAPI y documentación interactiva, fuera de /api/v1."
    }
  ],
  "security": [],
  "paths": {
    "/api/v1/registrations": {
      "post": {
        "tags": [
          "Registro"
        ],
        "summary": "Alta de cuenta de usuario",
        "description": "Crea una cuenta de usuario en estado `pending` y tipo `trader`, con la\ncontraseña almacenada como hash seguro, y envía el correo de\nconfirmación.\n\nEl servidor valida el CAPTCHA contra Google reCAPTCHA, aplica un límite\nde 5 intentos cada 15 minutos por IP y por correo, valida el correo con\nla regla pragmática del contrato (sin normalizar, sensible a\nmayúsculas/minúsculas), aplica la política de contraseña y exige el\nidioma obligatorio (`es` o `en`). El correo de confirmación se envía en\nel idioma indicado. Si el envío del correo falla, el alta se\nrevierte/compensa y no se consolida ninguna cuenta `pending`.\n\nNo crea sesión ni cookie de sesión. El mensaje de error para un correo\nya registrado (`pending` o `active`) es genérico y no revela su\nexistencia. Los detalles de error incluyen un `code` estable por campo\npara que la UI traduzca por `(error.code, detail.code)`.\n",
        "operationId": "registerUser",
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RegisterUserRequest"
              }
            }
          }
        },
        "responses": {
          "201": {
            "description": "Cuenta creada en estado `pending` y correo de confirmación enviado.\nNo se crea sesión ni cookie.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RegistrationCreatedResponse"
                },
                "examples": {
                  "pending": {
                    "value": {
                      "status": "pending"
                    }
                  }
                }
              }
            }
          },
          "400": {
            "description": "JSON mal formado o petición no interpretable.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "badRequest": {
                    "value": {
                      "error": {
                        "code": "BAD_REQUEST",
                        "message": "La petición no es válida",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "409": {
            "description": "El correo ya está registrado en estado `active` o `pending`. Se\ndevuelve el mismo mensaje genérico en ambos casos, sin revelar si el\ncorreo existe, y no se crea otra cuenta ni se reenvía confirmación.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "registrationRejected": {
                    "value": {
                      "error": {
                        "code": "REGISTRATION_REJECTED",
                        "message": "No se pudo completar el registro",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "413": {
            "description": "Cuerpo de la petición demasiado grande (límite 100 KB).",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "payloadTooLarge": {
                    "value": {
                      "error": {
                        "code": "PAYLOAD_TOO_LARGE",
                        "message": "La petición es demasiado grande",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "422": {
            "description": "Datos inválidos: correo con formato inválido según la validación\npragmática, contraseña que incumple la política, confirmación que no\ncoincide, idioma ausente o distinto de `es`/`en`, o CAPTCHA\nausente/inválido/expirado/ya utilizado. `details` identifica cada\ncampo afectado con `field`, `code` estable y `message`.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "invalidEmail": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.email",
                            "code": "INVALID_EMAIL_FORMAT",
                            "message": "El formato del correo no es válido"
                          }
                        ]
                      }
                    }
                  },
                  "invalidPassword": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.password",
                            "code": "PASSWORD_POLICY",
                            "message": "La contraseña no cumple la política"
                          }
                        ]
                      }
                    }
                  },
                  "passwordMismatch": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.passwordConfirmation",
                            "code": "PASSWORD_CONFIRMATION_MISMATCH",
                            "message": "La confirmación de contraseña no coincide"
                          }
                        ]
                      }
                    }
                  },
                  "invalidLanguage": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.language",
                            "code": "LANGUAGE_INVALID",
                            "message": "El idioma es obligatorio y debe ser es o en"
                          }
                        ]
                      }
                    }
                  },
                  "invalidCaptcha": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.captchaToken",
                            "code": "CAPTCHA_INVALID",
                            "message": "El CAPTCHA no es válido o ha caducado"
                          }
                        ]
                      }
                    }
                  }
                }
              }
            }
          },
          "429": {
            "description": "Límite de intentos excedido: más de 5 solicitudes de registro en 15\nminutos desde la misma IP o para el mismo correo. Se rechaza aun con\ndatos y CAPTCHA válidos.\n",
            "headers": {
              "Retry-After": {
                "description": "Segundos hasta que se pueda reintentar.",
                "schema": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "rateLimited": {
                    "value": {
                      "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Demasiados intentos. Inténtalo de nuevo más tarde",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "500": {
            "description": "Error interno no controlado; nunca expone trazas ni detalles internos.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "internalError": {
                    "value": {
                      "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Error interno del servidor",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "503": {
            "description": "Servicio externo no disponible. Si el correo de confirmación no se\npudo enviar, el alta se revirtió/compensó y no se consolidó ninguna\ncuenta `pending`; el usuario debe reintentar. `CAPTCHA_UNAVAILABLE`\nindica que Google reCAPTCHA no respondió o falló (fail-closed).\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "emailDeliveryFailed": {
                    "value": {
                      "error": {
                        "code": "EMAIL_DELIVERY_FAILED",
                        "message": "No se pudo completar el registro. Inténtalo de nuevo",
                        "details": []
                      }
                    }
                  },
                  "captchaUnavailable": {
                    "value": {
                      "error": {
                        "code": "CAPTCHA_UNAVAILABLE",
                        "message": "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/registrations/confirmations": {
      "post": {
        "tags": [
          "Registro"
        ],
        "summary": "Confirmar correo electrónico y activar la cuenta",
        "description": "Recibe el token del enlace de confirmación (un solo uso y sin\ncaducidad). Si es válido y la cuenta está `pending`, la pasa a `active`.\nUn token ya utilizado o no válido se rechaza sin cambiar el estado de la\ncuenta. No inicia sesión ni crea sesión: tras confirmar, el usuario pasa\npor Login.\n\nSe usa `POST` (no `GET`) para que un prefetch o escáner de correo no\nconsuma el token.\n",
        "operationId": "confirmEmail",
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ConfirmEmailRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Correo confirmado; la cuenta pasa a estado `active`. No se inició\nsesión ni se creó cookie de sesión.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ConfirmEmailResponse"
                },
                "examples": {
                  "active": {
                    "value": {
                      "status": "active"
                    }
                  }
                }
              }
            }
          },
          "400": {
            "description": "JSON mal formado o petición no interpretable.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "badRequest": {
                    "value": {
                      "error": {
                        "code": "BAD_REQUEST",
                        "message": "La petición no es válida",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "404": {
            "description": "Token de confirmación no válido (no corresponde a ninguna cuenta).\nLa cuenta, si existe, no cambia de estado.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "invalidToken": {
                    "value": {
                      "error": {
                        "code": "CONFIRMATION_TOKEN_INVALID",
                        "message": "El enlace de confirmación no es válido",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "409": {
            "description": "Token de confirmación ya utilizado. La cuenta no cambia de estado.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "alreadyUsed": {
                    "value": {
                      "error": {
                        "code": "CONFIRMATION_TOKEN_ALREADY_USED",
                        "message": "El enlace de confirmación ya fue utilizado",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "413": {
            "description": "Cuerpo de la petición demasiado grande (límite 100 KB).",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "payloadTooLarge": {
                    "value": {
                      "error": {
                        "code": "PAYLOAD_TOO_LARGE",
                        "message": "La petición es demasiado grande",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "422": {
            "description": "Token ausente o con formato inválido.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "missingToken": {
                    "value": {
                      "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "La petición no es válida",
                        "details": [
                          {
                            "field": "body.token",
                            "code": "REQUIRED_FIELD",
                            "message": "El token es obligatorio"
                          }
                        ]
                      }
                    }
                  }
                }
              }
            }
          },
          "500": {
            "description": "Error interno no controlado; nunca expone trazas ni detalles internos.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "internalError": {
                    "value": {
                      "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Error interno del servidor",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/session": {
      "get": {
        "tags": [
          "Autenticación"
        ],
        "summary": "Obtener el estado de sesión y el token CSRF vigente",
        "description": "Devuelve si la petición posee una sesión autenticada válida y el token\nCSRF vigente de la sesión. Si no llega una cookie `dcs_session` válida,\ncrea una sesión anónima de pre-autenticación y emite la cookie\npersistente (`Path=/; Max-Age=34560000; Expires=<400 días>; Secure;\nHttpOnly; SameSite=Lax`); no crea una sesión autenticada.\n\nEl frontend obtiene aquí el token CSRF que debe enviar en la cabecera\n`X-CSRF-Token` en `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`\ny en las operaciones autenticadas que cambian estado (P-8, REQ-021).\n\nLa sesión no caduca por tiempo (P-2; D-3): no existe expiración absoluta\nni por inactividad ni opción «recordarme». Las sesiones anónimas con\nmás de 24 h se purgan de forma oportunista.\n",
        "operationId": "getAuthSession",
        "security": [],
        "responses": {
          "200": {
            "description": "Estado de sesión y token CSRF vigente.",
            "headers": {
              "Set-Cookie": {
                "description": "Cookie `dcs_session` con la sesión anónima recién creada o\nrenovada (solo si no había una sesión válida). Atributos:\n`Path=/; Max-Age=34560000; Expires=<400 días>; Secure;\nHttpOnly; SameSite=Lax`.\n",
                "schema": {
                  "type": "string"
                }
              },
              "Cache-Control": {
                "description": "Siempre `no-store`.",
                "schema": {
                  "type": "string",
                  "const": "no-store"
                }
              }
            },
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SessionResponse"
                },
                "examples": {
                  "anonymous": {
                    "value": {
                      "authenticated": false,
                      "csrfToken": "3Kx7nS0r1Qv9mWc2bYp4zL8fT6hJdAeR"
                    }
                  },
                  "authenticated": {
                    "value": {
                      "authenticated": true,
                      "csrfToken": "3Kx7nS0r1Qv9mWc2bYp4zL8fT6hJdAeR"
                    }
                  }
                }
              }
            }
          },
          "500": {
            "description": "Error interno no controlado; nunca expone trazas ni detalles internos.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "internalError": {
                    "value": {
                      "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Error interno del servidor",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/login": {
      "post": {
        "tags": [
          "Autenticación"
        ],
        "summary": "Iniciar sesión",
        "description": "Autentica a un usuario con cuenta en estado `activo` mediante correo\nelectrónico y contraseña, exige un CAPTCHA verificado en servidor y una\nsesión de pre-autenticación con token CSRF válido.\n\nOrden y reglas:\n- Exige la cookie de sesión emitida por `GET /api/v1/auth/session` y la\n  cabecera `X-CSRF-Token` ligada a esa sesión; si faltan o no coinciden\n  se rechaza con `403 CSRF_INVALID`.\n- Aplica un límite de 5 intentos fallidos cada 15 minutos por IP y por\n  correo literal, computados de forma independiente; al superarlo\n  responde `429 RATE_LIMIT_EXCEEDED` con `Retry-After`, de forma\n  genérica y sin revelar si la cuenta existe.\n- Verifica el token de CAPTCHA contra Google reCAPTCHA en servidor\n  (reCAPTCHA v2, ADR-0007); un token ausente, inválido, expirado o ya\n  usado se rechaza con el fallo genérico.\n- Compara el correo de forma literal, sin normalización ni recorte de\n  espacios (RT-9), y verifica la contraseña contra su hash almacenado.\n- Solo concede acceso si la cuenta está `activo` (una cuenta `pending`\n  no puede iniciar sesión).\n\nCualquier fallo de credenciales (correo inexistente o contraseña\nincorrecta), cuenta `pending`, CAPTCHA fallido o campos de correo y/o\ncontraseña ausentes o inválidos produce **siempre la misma respuesta**\n`401 LOGIN_FAILED` con `error.message` genérico y `details: []`, sin\nrevelar la existencia ni el estado de la cuenta y sin crear sesión\nautenticada ni cookie de sesión nueva.\n\nEn el éxito se regenera el identificador de sesión y el token CSRF: se\nborra la sesión anónima y se crea una sesión autenticada nueva con la\ncookie persistente `dcs_session` (`Secure`, `HttpOnly`, `SameSite=Lax`,\nsin caducidad de servidor; P-2, P-8, D-3). El cuerpo devuelve el nuevo\n`csrfToken`.\n",
        "operationId": "loginUser",
        "security": [
          {
            "sessionCookie": [],
            "csrfToken": []
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/LoginRequest"
              }
            }
          }
        },
        "responses": {
          "200": {
            "description": "Sesión autenticada creada: la sesión anónima previa se invalida y\nse regenera el identificador de sesión y el token CSRF. La cookie\n`dcs_session` es persistente (no de sesión de navegador) y no\ncaduca por tiempo.\n",
            "headers": {
              "Set-Cookie": {
                "description": "Cookie `dcs_session` con el identificador regenerado:\n`Path=/; Max-Age=34560000; Expires=<400 días>; Secure;\nHttpOnly; SameSite=Lax`.\n",
                "schema": {
                  "type": "string"
                }
              },
              "Cache-Control": {
                "description": "Siempre `no-store`.",
                "schema": {
                  "type": "string",
                  "const": "no-store"
                }
              }
            },
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/LoginResponse"
                },
                "examples": {
                  "authenticated": {
                    "value": {
                      "status": "authenticated",
                      "csrfToken": "9Qm2vR8tLc0pXs7nWb3yKd5fHj1zEu6T"
                    }
                  }
                }
              }
            }
          },
          "400": {
            "description": "JSON mal formado o petición no interpretable.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "badRequest": {
                    "value": {
                      "error": {
                        "code": "BAD_REQUEST",
                        "message": "La petición no es válida",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "401": {
            "description": "Fallo de autenticación genérico. Se usa la misma respuesta para\ncredenciales incorrectas, correo inexistente, cuenta `pending`,\nCAPTCHA ausente/inválido/expirado/usado y campos ausentes o\ninválidos. No revela la existencia ni el estado de la cuenta y no\ncrea sesión autenticada ni cookie de sesión nueva.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "loginFailed": {
                    "value": {
                      "error": {
                        "code": "LOGIN_FAILED",
                        "message": "No se pudo iniciar sesión",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "403": {
            "description": "Token CSRF ausente o no válido para la sesión de pre-autenticación,\no sesión no válida. No se ejecuta la autenticación ni se consume\nintento.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "csrfInvalid": {
                    "value": {
                      "error": {
                        "code": "CSRF_INVALID",
                        "message": "La petición no es válida",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "413": {
            "description": "Cuerpo de la petición demasiado grande (límite 100 KB).",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "payloadTooLarge": {
                    "value": {
                      "error": {
                        "code": "PAYLOAD_TOO_LARGE",
                        "message": "La petición es demasiado grande",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "429": {
            "description": "Límite de intentos superado: 5 intentos fallidos en 15 minutos\ndesde la misma IP o para el mismo correo literal (dimensiones\nindependientes; solo cuentan fallos; un éxito no reinicia el\ncontador). Se rechaza aun con credenciales y CAPTCHA válidos, de\nforma genérica y sin revelar si la cuenta existe, y sin bloqueo\npermanente: pasada la ventana se permite un nuevo intento.\n",
            "headers": {
              "Retry-After": {
                "description": "Segundos hasta que se pueda reintentar.",
                "schema": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "rateLimited": {
                    "value": {
                      "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Demasiados intentos. Inténtalo de nuevo más tarde",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "503": {
            "description": "Proveedor de CAPTCHA no disponible o timeout (fail-closed). No se\nconcede acceso y no se consume intento de rate limit.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "captchaUnavailable": {
                    "value": {
                      "error": {
                        "code": "CAPTCHA_UNAVAILABLE",
                        "message": "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "500": {
            "description": "Error interno no controlado; nunca expone trazas ni detalles internos.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "internalError": {
                    "value": {
                      "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Error interno del servidor",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/auth/logout": {
      "post": {
        "tags": [
          "Autenticación"
        ],
        "summary": "Cerrar la sesión actual",
        "description": "Invalida en servidor la sesión actual (borra la fila de `sessions`) y\nlimpia la cookie `dcs_session` con `Max-Age=0`. Solo afecta a la sesión\nactual: en v1 no existe «cerrar sesión en todos los dispositivos» (P-3).\n\nSi hay una sesión autenticada válida, exige la cabecera `X-CSRF-Token`\nligada a esa sesión; si falta o no coincide responde `403 CSRF_INVALID`\nsin cerrar la sesión. Si no hay sesión válida, responde `204` de forma\nidempotente y limpia la cookie. La reutilización posterior de la cookie\nanterior no concede acceso.\n",
        "operationId": "logoutUser",
        "security": [
          {
            "sessionCookie": [],
            "csrfToken": []
          }
        ],
        "responses": {
          "204": {
            "description": "Sesión cerrada (o ya inexistente). Cookie `dcs_session` limpiada con\n`Max-Age=0`.\n",
            "headers": {
              "Set-Cookie": {
                "description": "Limpia la cookie: `dcs_session=; Path=/; Max-Age=0;\nExpires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly;\nSameSite=Lax`.\n",
                "schema": {
                  "type": "string"
                }
              },
              "Cache-Control": {
                "description": "Siempre `no-store`.",
                "schema": {
                  "type": "string",
                  "const": "no-store"
                }
              }
            }
          },
          "403": {
            "description": "Token CSRF ausente o no válido en una sesión autenticada válida. La\nsesión no se cierra.\n",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "csrfInvalid": {
                    "value": {
                      "error": {
                        "code": "CSRF_INVALID",
                        "message": "La petición no es válida",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          },
          "500": {
            "description": "Error interno no controlado; nunca expone trazas ni detalles internos.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                },
                "examples": {
                  "internalError": {
                    "value": {
                      "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "Error interno del servidor",
                        "details": []
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "/api/v1/health": {
      "get": {
        "tags": [
          "Salud"
        ],
        "summary": "Comprobar el estado de la API",
        "operationId": "getHealth",
        "security": [],
        "responses": {
          "200": {
            "description": "La API está operativa.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/HealthResponse"
                }
              }
            }
          }
        }
      }
    },
    "/openapi.json": {
      "get": {
        "tags": [
          "Documentación"
        ],
        "summary": "Contrato OpenAPI 3.2 en JSON",
        "description": "Sirve el documento OpenAPI de la API. Esta ruta queda fuera de `/api/v1`\n(constitución §6.2, ADR-0001).\n",
        "operationId": "getOpenApiDocument",
        "security": [],
        "responses": {
          "200": {
            "description": "Documento OpenAPI 3.2.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "description": "Documento OpenAPI 3.2."
                }
              }
            }
          }
        }
      }
    },
    "/reference": {
      "get": {
        "tags": [
          "Documentación"
        ],
        "summary": "Documentación interactiva con Scalar",
        "description": "Interfaz HTML de Scalar alimentada por `/openapi.json`. Esta ruta queda\nfuera de `/api/v1` (constitución §6.2, ADR-0001).\n",
        "operationId": "getApiReference",
        "security": [],
        "responses": {
          "200": {
            "description": "Interfaz interactiva de la API.",
            "content": {
              "text/html": {
                "schema": {
                  "type": "string"
                }
              }
            }
          }
        }
      }
    }
  },
  "components": {
    "securitySchemes": {
      "sessionCookie": {
        "type": "apiKey",
        "in": "cookie",
        "name": "dcs_session",
        "description": "Identificador opaco de sesión (MOD-002). Cookie persistente emitida por\n`GET /api/v1/auth/session` (sesión anónima) y regenerada en\n`POST /api/v1/auth/login` (sesión autenticada). Atributos `Path=/;\nMax-Age=34560000; Expires=<400 días>; Secure; HttpOnly; SameSite=Lax`.\nNo tiene caducidad de servidor (P-2; D-3).\n"
      },
      "csrfToken": {
        "type": "apiKey",
        "in": "header",
        "name": "X-CSRF-Token",
        "description": "Token CSRF de sincronización ligado a la sesión (ADR-0016), obtenido en\n`GET /api/v1/auth/session` y regenerado tras `POST /api/v1/auth/login`.\nObligatorio en el login, en el logout (si hay sesión válida) y en las\noperaciones autenticadas que cambian estado.\n"
      }
    },
    "schemas": {
      "Email": {
        "type": "string",
        "minLength": 3,
        "maxLength": 254,
        "pattern": "^(?=.{3,254}(?![\\s\\S]))(?=[^@]{1,64}@)(?=[^@]+@[^@]{1,253}(?![\\s\\S]))[A-Za-z0-9_%+-]+(?:\\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}(?![\\s\\S])",
        "description": "Validación pragmática del correo (ADR-0012, OQ-2), no RFC 5322\ncompleta. Se evalúa tal cual se introduce, sin normalizar: no se\nrecortan espacios y la comparación de unicidad distingue\nmayúsculas/minúsculas.\n\nRegla exacta:\n- longitud total 3–254 caracteres;\n- sin espacios ni caracteres de control;\n- exactamente una `@`;\n- parte local 1–64 caracteres, segmentos `[A-Za-z0-9_%+-]+` separados\n  por un único punto, sin punto inicial/final ni consecutivos;\n- dominio 1–253 caracteres, al menos dos etiquetas separadas por punto,\n  cada etiqueta `[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?`, y TLD\n  alfabético `[A-Za-z]{2,63}`.\n",
        "examples": [
          "usuario@example.com",
          "Usuario@example.com"
        ]
      },
      "Password": {
        "type": "string",
        "minLength": 8,
        "maxLength": 15,
        "pattern": "^(?=[\\s\\S]*[A-Z])(?=[\\s\\S]*[a-z])(?=[\\s\\S]*[0-9])(?=[\\s\\S]*[\\x21-\\x2F\\x3A-\\x40\\x5B-\\x60\\x7B-\\x7E])[\\s\\S]+(?![\\s\\S])",
        "description": "Política de contraseña (REQ-004, RB-1): 8–15 caracteres (longitud en\ncaracteres/puntos de código Unicode) e incluye al menos una mayúscula\nASCII (`A-Z`), una minúscula ASCII (`a-z`), un dígito (`0-9`) y un\nsímbolo ASCII imprimible no alfanumérico\n(`\\x21-\\x2F`, `\\x3A-\\x40`, `\\x5B-\\x60`, `\\x7B-\\x7E`; el espacio no\ncuenta como símbolo).\n",
        "examples": [
          "Clave#Segura1"
        ]
      },
      "Language": {
        "type": "string",
        "enum": [
          "es",
          "en"
        ],
        "description": "Idioma obligatorio del registro (REQ-021, RB-7; CA-1, CA-22). El correo\nde confirmación se envía en este idioma. Ausente o distinto de `es`/`en`\nproduce un detalle de validación con `field: body.language` y\n`code: LANGUAGE_INVALID`.\n",
        "examples": [
          "es",
          "en"
        ]
      },
      "RegisterUserRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "email",
          "password",
          "passwordConfirmation",
          "language",
          "captchaToken"
        ],
        "properties": {
          "email": {
            "$ref": "#/components/schemas/Email"
          },
          "password": {
            "$ref": "#/components/schemas/Password"
          },
          "passwordConfirmation": {
            "type": "string",
            "description": "Debe coincidir exactamente con `password` (REQ-005, RB-3). No se\nnormaliza.\n"
          },
          "language": {
            "$ref": "#/components/schemas/Language"
          },
          "captchaToken": {
            "type": "string",
            "minLength": 1,
            "description": "Token obtenido del widget Google reCAPTCHA v2 (ADR-0007). El\nservidor lo verifica obligatoriamente contra Google reCAPTCHA antes\nde ejecutar el alta.\n"
          }
        }
      },
      "RegistrationCreatedResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "status"
        ],
        "properties": {
          "status": {
            "type": "string",
            "const": "pending",
            "description": "Estado de la cuenta recién creada."
          }
        }
      },
      "ConfirmEmailRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "token"
        ],
        "properties": {
          "token": {
            "type": "string",
            "minLength": 1,
            "maxLength": 256,
            "description": "Token opaco del enlace de confirmación, de un solo uso y sin\ncaducidad. No se registra en logs.\n"
          }
        }
      },
      "ConfirmEmailResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "status"
        ],
        "properties": {
          "status": {
            "type": "string",
            "const": "active",
            "description": "Estado de la cuenta tras confirmar el correo."
          }
        }
      },
      "SessionResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "authenticated",
          "csrfToken"
        ],
        "properties": {
          "authenticated": {
            "type": "boolean",
            "description": "`true` si la petición posee una sesión autenticada válida de una\ncuenta `activo`; `false` para una sesión anónima de\npre-autenticación.\n"
          },
          "csrfToken": {
            "type": "string",
            "minLength": 1,
            "description": "Token CSRF vigente de la sesión (32 bytes aleatorios en `base64url`).\nDebe enviarse en la cabecera `X-CSRF-Token` en las operaciones\nprotegidas.\n"
          }
        }
      },
      "LoginRequest": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "email",
          "password",
          "captchaToken"
        ],
        "properties": {
          "email": {
            "type": "string",
            "minLength": 1,
            "maxLength": 254,
            "description": "Correo electrónico tal cual lo introduce el usuario. Se compara de\nforma literal, sin normalización ni recorte de espacios (RT-9); no\nse aplica la regla de formato del alta porque cualquier valor se\nbusca literalmente y su fallo devuelve el mismo error genérico.\n",
            "examples": [
              "usuario@example.com",
              "Usuario@example.com"
            ]
          },
          "password": {
            "type": "string",
            "minLength": 1,
            "maxLength": 256,
            "description": "Contraseña en claro solo durante la petición (siempre por HTTPS). Se\nverifica contra el hash almacenado; nunca se registra. Longitud\nmáxima defensiva de 256 caracteres.\n"
          },
          "captchaToken": {
            "type": "string",
            "minLength": 1,
            "maxLength": 4096,
            "description": "Token del widget Google reCAPTCHA v2 (ADR-0007). El servidor lo\nverifica obligatoriamente contra Google reCAPTCHA; ausente,\ninválido, expirado o ya utilizado produce el error genérico de login.\n"
          }
        }
      },
      "LoginResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "status",
          "csrfToken"
        ],
        "properties": {
          "status": {
            "type": "string",
            "const": "authenticated",
            "description": "Resultado del login."
          },
          "csrfToken": {
            "type": "string",
            "minLength": 1,
            "description": "Nuevo token CSRF de la sesión autenticada (regenerado junto con el\nidentificador de sesión).\n"
          }
        }
      },
      "HealthResponse": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "status"
        ],
        "properties": {
          "status": {
            "type": "string",
            "examples": [
              "ok"
            ]
          }
        }
      },
      "ErrorDetail": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "field",
          "code",
          "message"
        ],
        "properties": {
          "field": {
            "type": "string",
            "description": "Ruta del campo afectado, por ejemplo `body.email`."
          },
          "code": {
            "type": "string",
            "enum": [
              "INVALID_EMAIL_FORMAT",
              "PASSWORD_POLICY",
              "PASSWORD_CONFIRMATION_MISMATCH",
              "CAPTCHA_INVALID",
              "LANGUAGE_INVALID",
              "REQUIRED_FIELD",
              "INVALID_FIELD",
              "UNEXPECTED_FIELD"
            ],
            "description": "Código estable del detalle para que la UI traduzca por\n`(error.code, detail.code)` sin depender del texto de `message`.\n"
          },
          "message": {
            "type": "string",
            "description": "Descripción legible del problema."
          }
        }
      },
      "ErrorResponse": {
        "type": "object",
        "required": [
          "error"
        ],
        "properties": {
          "error": {
            "type": "object",
            "required": [
              "code",
              "message",
              "details"
            ],
            "properties": {
              "code": {
                "type": "string",
                "description": "Código estable y semántico del error."
              },
              "message": {
                "type": "string",
                "description": "Mensaje legible; nunca incluye trazas ni detalles internos."
              },
              "details": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/ErrorDetail"
                },
                "description": "Lista de detalles de validación; puede estar vacía."
              }
            }
          }
        }
      }
    }
  }
};
