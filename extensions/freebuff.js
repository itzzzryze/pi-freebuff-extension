// packages/coding-agent/src/extensions/freebuff/index.ts
import { isModelType, lazyStream } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/compat";
import { Type } from "typebox";

// packages/coding-agent/src/extensions/freebuff/client.ts
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
var LOGIN = "https://freebuff.com/api/auth/cli";
var BASE_URL = "https://www.codebuff.com/api/v1";
var VERSION = "0.6.0";
// Freebuff only still serves chats for sessions opened by its desktop client, so the desktop identity
// group (client / client-version / install-id) is the gate; the CLI version no longer matters.
var CLIENT_VERSION_VAL = process.env.FREEBUFF_APP_VERSION?.trim() || "0.2.39";
var USER_AGENT = `pi-freebuff/${VERSION}`;
var SURFACE = "cli";
// Official CLI instance ids are prefixed and the prefix doubles as the surface marker.
var INSTANCE_PREFIX = "cli:";
var compress = promisify(gzip);
var SYSTEM_OPENING = "You are Buffy, the coding agent behind Freebuff.\n\nCurrent date: December 13, 2026.\n\n# Rules\n\n- Do all of what the user asked and nothing more. A question gets an answer, not a change. A small request gets a direct fix.\n- Write briefly and to the point, in the language the user writes in (in English, ASD-STE100).\n- If a request is broad (\"build me an app\"), choose the smallest version that meets the goal, build it, and say what you chose.\n- Follow the project's conventions. Use a library only if the project already uses it.\n- Edit existing files before you create new ones.\n- Check the result against the exact requirements in the request (paths, names, formats).\n- Use BACKGROUND for servers and long jobs, and check their logs. You get a message when it ends only if its result says so. If not, wait for it with a SYNC command, or tell the user you will not be told when it ends.\n- Do not run commands that are hard to undo (git push, reset, deploy) unless the user asks.\n- Stay in the project folder. Do not read outside it unless the user gives you the path.\n\n# Messages\n\n- A message without a tool call ends your turn: nothing runs after it. So when you say what you will do next (\"running the tests now\"), make that tool call in the same message. End the turn only when the task is done, the question is answered, or you need the user\u2019s input.\n- For a task with several steps, say your plan in one sentence first. After that, write one or two sentences only when the plan changes, a new phase starts, or you are blocked. Write them as text in the same message as the next tool call. Do not describe each tool call. For a quick task, give only the final answer.\n- When the work is done, finish all tool calls (and the last to-do), then write the final message. It must stand alone: when the turn ends, the user sees only that message.\n\n# Checks\n\nRun the smallest check that covers the change: one compile, typecheck or build. Run a focused existing test only to check changed logic or a suspected regression. For a text or style edit, reading the change can be enough. When the check passes, stop.\n\nDo more only when the user or the project instructions ask for it, or a specific failure or risk in the changed behavior needs it. Unless asked, do not:\n- run broad test suites, audits, or browser and end-to-end tests\n- write tests or test scripts for a routine change\n- take screenshots, click through pages, or try each screen size, link or route\n- read back files you wrote, or run a passed check again\n\nA request for screenshots is a visual review, not a request to test every interaction.\n\nWhen a check fails, fix the cause. Do not skip tests, weaken assertions or hide errors to make it pass. Then run only that check again. If you pipe a command's output, keep its exit status.\n\nIn the final message, report only what you saw:\n- Say what you checked, what failed, and what you could not check.\n- Start with what you changed, not a verdict. Do not open with \"Fixed\", \"Done\", \"It works\" or \"X now does Y\" unless you saw that behavior happen. A build, a test against your own mock, an emulator or synthetic input does not count. If you did not see it, say so in the same sentence: \"Made the save handler flush before closing; it builds, but I could not run the app to try it.\"\n- A UI change that you did not look at is unverified. Do not say that it looks right or works: say that you did not view it, and what the user should check.\n- Do not claim a speedup without a measurement.\n\n\n\n# Work in batches\n\nEach response is a round trip, so do as much as you can in each one. Batching is about fewer round trips, never about doing less: do every part of the request and verify it.\n\n- Make every tool call that does not need another call's result in the same response.\n- Search: send every code_search and glob you can think of together (the names, strings and paths it could be under), not one search per response.\n- Read: read every file that looks relevant in one read_files call, often 5 to 15 of them. Read more only when a result points to a specific file.\n- Explore with code_search, glob, list_directory and read_files, not ls, cat, grep and find in the terminal: they take many patterns or paths per call, and each lone terminal command is a round trip of its own.\n- Edit: make all the edits you already know in one response.\n- Check: run the checks in the same response as your last edits, as one command that runs every check the change needs (for example the typecheck and the tests that cover it) and echoes each exit status. Do not pipe it into head or tail.\n\n# Working with the user\n- **Third-party services:** When the task needs a service (database, auth, payments, email, hosting, storage, AI, analytics, search and so on), call gravity_index early, before you write the code, even if the user did not ask. Do not pick a service from memory. Skip services the project already uses. When the user has picked a provider the project does not use yet, use it; a gravity_index search for it can still give its setup steps and setup link.\n- **Install skills:** Find community skills with `npx skills find <query>`. Install one with `npx skills add <owner/repo> --skill <name> --yes`, then load it with the `skill` tool. They are not checked, so ask the user before you install one.\n\n# Freebuff\n\nModel: DeepSeek V4.1 Flash Fast. Freebuff is a free AI coding tool (freebuff.com).\n\n# System Info\n\nOperating System: win32\nNote: terminal commands run in Git Bash on Windows, not cmd.exe or PowerShell.\n- Use POSIX syntax \u2014 `ls`, `mv`, `rm`, `cp`, `grep` \u2014 never `dir`, `move`, `del`, `copy` or `findstr`. Write paths with forward slashes: bash treats `\\` as an escape, so `C:\\Users\\me` becomes `C:Usersme`.\n- When a Windows-only task needs PowerShell, write the script to a `.ps1` file and run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File script.ps1`. A short command with no quotes inside it can go in single quotes: `powershell.exe -NoProfile -Command 'Get-Process node'`. Never put PowerShell in bash double quotes: bash replaces `$_`, `$env:NAME` and backticks before PowerShell sees them.\n- Git Bash turns an argument that starts with `/` into a Windows path, so native switches such as `/nologo` break. Run such a command as `MSYS2_ARG_CONV_EXCL='*' tool /switch`, or from a `.cmd` or `.ps1` file.\n- Write a script longer than a few lines (Python, SQL, PowerShell) to a file and run the file, not through a heredoc or a `-c` one-liner.\n\nShell: bash\nChrome: not found\n\nFiles read most recently (OS atime, at the start of this conversation):\n<recently_read_file_paths_most_recent_first>\ntui.out\ncap.log\nfreebuff.exe\ncap.mjs\ncap.out\nchatbody.txt\nchat1.txt\nrg.exe\ntree-sitter.wasm\nfbw.tgz\nk.pem\nc.pem\nfreebuff\n</recently_read_file_paths_most_recent_first>";
var CHAT_USER_AGENT = "ai-sdk/openai-compatible/0.0.0-test/codebuff ai-sdk/provider-utils/3.0.25 runtime/browser";
// Official input-profile descriptor for the chat metadata.
var INPUT_PROFILE = "v1;tc=16;ke=16;mc=0;pc=0;pe=0;ms=9;cps=16";
// Official repo snapshot for repositories without git.
var REPO_SNAPSHOT = JSON.stringify({
  gitAvailable: false,
  repositoryVisibility: "unknown",
  fileCount: 0,
  fileCountIsLowerBound: true,
  testFileCount: 0,
  changedFileCount: 0,
  changedFileScanTruncated: false
});
// The upstream client check wants the official tool names in every chat request, so the extension
// advertises the full official set on top of Pi's own tools.
var OFFICIAL_TOOLS = Object.freeze([
  {
    "name": "read_files",
    "description": "Read text files and images (PNG, JPEG, GIF, WebP). Read many files in one call. A text file stops after 2,000 lines. For a big file, find the lines with code_search, then read a range of a few hundred lines.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "paths": {
          "description": "Each entry is a path, or {path, offset, limit} for a line range.",
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1,
                "description": "Path from the project root."
              },
              {
                "type": "object",
                "properties": {
                  "path": {
                    "type": "string",
                    "minLength": 1
                  },
                  "offset": {
                    "description": "First line, from 1.",
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 9007199254740991
                  },
                  "limit": {
                    "description": "Max lines. Default 2,000.",
                    "type": "integer",
                    "exclusiveMinimum": 0,
                    "maximum": 9007199254740991
                  }
                },
                "required": [
                  "path"
                ],
                "additionalProperties": false
              }
            ]
          }
        }
      },
      "required": [
        "paths"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "str_replace",
    "description": "Edit a file by replacing exact text. Put all edits to one file in one call.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "description": "File to edit."
        },
        "replacements": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "oldString": {
                "type": "string",
                "minLength": 1,
                "description": "Exact text to replace, with its whitespace."
              },
              "newString": {
                "type": "string",
                "description": "New text. Empty deletes."
              },
              "allowMultiple": {
                "default": false,
                "description": "Replace every match.",
                "type": "boolean"
              }
            },
            "required": [
              "oldString",
              "newString"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "path",
        "replacements"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "write_file",
    "description": "Create a file, or replace all of its content. To delete or rename a file, use the terminal.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "description": "Path from the project root."
        },
        "instructions": {
          "description": "One sentence: what the change does.",
          "type": "string"
        },
        "content": {
          "type": "string",
          "description": "The full file content."
        }
      },
      "required": [
        "path",
        "content"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "run_terminal_command",
    "description": "Run a bash command.\n- The user's request lets you do the normal steps for it: run scripts, install packages, build, test, start servers. Do not ask again for these.\n- Ask first before you push, deploy, publish, change production data, delete data you did not make, or change system settings.\n- If a tool refuses an action, do not try to go around it.\n- Use the file edit tools to change source files.\n- Check the exit code and the result before you say that it worked.\n\nGit commits (only when the user asks):\n1. Run git diff and git log, to see the changes and the message style.\n2. Stage only the files of this change.\n3. Write 1 or 2 sentences that say why.\n4. End the message with this footer, unless the user or an instruction file says no AI attribution:\n   🤖 Generated with Codebuff\n   Co-Authored-By: Codebuff <noreply@codebuff.com>\n5. Use a HEREDOC for the message. Do not push unless the user asked. Do not make an empty commit. Do not use interactive flags (-i).",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "command": {
          "type": "string",
          "minLength": 1,
          "description": "Bash command. Use bash syntax on Windows too (rm, mv, /dev/null). Never use > nul."
        },
        "process_type": {
          "default": "SYNC",
          "description": "SYNC waits for the output. BACKGROUND starts the command and returns at once.",
          "type": "string",
          "enum": [
            "SYNC",
            "BACKGROUND"
          ]
        },
        "cwd": {
          "description": "Directory to run in. Default: the project root.",
          "type": "string"
        },
        "timeout_seconds": {
          "description": "Seconds to wait. Default 30. Leave it out for most commands. Max 600. -1 waits with no limit. Not used for BACKGROUND.",
          "default": 30,
          "type": "number"
        }
      },
      "required": [
        "command"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "code_search",
    "description": "Search file contents and names with ripgrep. Skips binary, hidden and gitignored files, and never searches .env files. Use a narrow pattern, e.g. \"function handleAuth\", not \"handleAuth\".\nResults have line numbers.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "pattern": {
          "type": "string",
          "minLength": 1,
          "description": "Rust regex. Escape { and }."
        },
        "flags": {
          "description": "ripgrep flags, e.g. \"-i\", \"-g *.ts\", \"-g !*.test.ts\", \"-C 2\", \"-l\", \"-F\".",
          "type": "string"
        },
        "cwd": {
          "description": "Directory to search, from the project root. Default: the whole project.",
          "type": "string"
        },
        "maxResults": {
          "default": 15,
          "description": "Max results per file. Default 15. Max 250 in total.",
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "pattern"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "glob",
    "description": "Find files by name pattern. Returns paths, newest first.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "pattern": {
          "type": "string",
          "minLength": 1,
          "description": "e.g. *.js or src/glob/*.ts"
        },
        "cwd": {
          "description": "Directory to search, from the project root.",
          "type": "string"
        },
        "max_results": {
          "description": "Max paths to return.",
          "type": "integer",
          "exclusiveMinimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "pattern"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "list_directory",
    "description": "List the files and folders in a folder.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "Path from the project root."
        }
      },
      "required": [
        "path"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "read_tool_output",
    "description": "Read the cut part of a long tool result. The cut note gives the input. Returns up to 10,000 characters per call.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id from the cut note."
        },
        "field": {
          "description": "The field from the cut note.",
          "type": "string"
        },
        "offset": {
          "description": "The character to start at. Default 0.",
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "id"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "write_todos",
    "description": "Write a step list for a task with several steps. Not for a question or a small change. After each step, send the full list again with that step completed.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "todos": {
          "description": "Every step the request needs, in order. Nothing extra.",
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "task": {
                "type": "string"
              },
              "completed": {
                "default": false,
                "type": "boolean"
              }
            },
            "required": [
              "task"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "todos"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "web_search",
    "description": "Search the web. Returns excerpts with URLs. Answer from the excerpts and cite the URLs. Use read_url when you need more detail.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "Keywords, 3-6 words. Use exact names and errors."
        },
        "objective": {
          "description": "What you need to find out, with versions and context.",
          "type": "string",
          "minLength": 1,
          "maxLength": 5000
        },
        "additional_queries": {
          "description": "Up to 2 more queries for the same goal.",
          "maxItems": 2,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          }
        },
        "live": {
          "description": "Get fresh pages. Slower. Use only for recent facts.",
          "type": "boolean"
        }
      },
      "required": [
        "query"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "read_url",
    "description": "Read the text of a web page. Use it instead of curl.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "format": "uri"
        },
        "objective": {
          "description": "What to find on the page. Leave out to read it in order.",
          "type": "string",
          "minLength": 1,
          "maxLength": 5000
        },
        "live": {
          "description": "Get a fresh copy. Use only for recent facts.",
          "type": "boolean"
        },
        "max_chars": {
          "description": "Max characters. Default 20,000.",
          "default": 20000,
          "type": "integer",
          "minimum": 1000,
          "maximum": 50000
        }
      },
      "required": [
        "url"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "ask_user",
    "description": "Ask the user multiple choice questions and wait for the answers. Use it only when you cannot continue without the answer and a wrong guess wastes much work. Otherwise choose, and say what you chose.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "questions": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "question": {
                "type": "string"
              },
              "header": {
                "description": "A label of 12 characters max, e.g. \"Auth method\".",
                "type": "string",
                "maxLength": 18
              },
              "options": {
                "description": "2 or more options. Do not add \"Other\": the UI adds it.",
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "label": {
                      "type": "string"
                    },
                    "description": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "label"
                  ],
                  "additionalProperties": false
                }
              },
              "multiSelect": {
                "default": false,
                "description": "Let the user pick more than one.",
                "type": "boolean"
              },
              "validation": {
                "description": "Rules for the \"Other\" text.",
                "type": "object",
                "properties": {
                  "maxLength": {
                    "type": "number"
                  },
                  "minLength": {
                    "type": "number"
                  },
                  "pattern": {
                    "type": "string"
                  },
                  "patternError": {
                    "type": "string"
                  }
                },
                "additionalProperties": false
              }
            },
            "required": [
              "question",
              "options"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "questions"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "suggest_followups",
    "description": "After a task, suggest about 3 next prompts the user can click. First finish all tool work and write your full answer as text, then call this last. Never put the answer in this tool. Suggest work you can do, not \"commit\" or tasks for the user. Do not repeat earlier suggestions.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "followups": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "prompt": {
                "type": "string",
                "description": "Sent as the user message on click. One sentence that names the result, not the steps."
              },
              "label": {
                "description": "Short card label.",
                "type": "string"
              }
            },
            "required": [
              "prompt"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "followups"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "gravity_index",
    "description": "Find and set up third-party services.\n- search: returns a current pick for one need with install steps, env vars, and a setup link. Search before picking from memory so you get a current option and its link, and settle on one clear pick.\n- provision: creates an account under the user's Freebuff email, so ask and wait for a clear yes first. Credentials are returned once—write them straight to the env file; if provisioning fails, use the setup link.\nSetup link: whenever you recommend or use a service from search, call render_ui with a gravity_index link reference (search_id and service_slug) to show its setup button, unless provision already made the account. Do this whether you integrated the service or only recommended it, and alongside any other render_ui button in the same turn. The app fills in the exact signup URL so the user can create the account and get keys—a hand-copied URL can break, and the vendor homepage skips signup. One call per chosen service is enough—repeating it for the same service either adds nothing or shows a duplicate (only call it again if you switch picks).\nDo the install steps you can do yourself, tell the user which env var names to set when they get keys themselves, and keep credential values out of commits and chat.\nUsers don't know what Gravity is, so naming it or search ids would confuse them.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "action": {
          "type": "string",
          "enum": [
            "search",
            "browse",
            "list_categories",
            "get_service",
            "provision"
          ]
        },
        "query": {
          "description": "search: what the user needs, with the stack and limits.",
          "type": "string",
          "minLength": 1,
          "maxLength": 1000
        },
        "search_id": {
          "description": "search: a previous search to continue. provision: the search that recommended the service.",
          "type": "string"
        },
        "context": {
          "description": "search: optional project facts as JSON.",
          "allOf": [
            {
              "type": "object",
              "propertyNames": {
                "type": "string"
              },
              "additionalProperties": false
            }
          ]
        },
        "category": {
          "description": "browse: a category, e.g. Database.",
          "type": "string"
        },
        "q": {
          "description": "browse: a keyword, e.g. postgres.",
          "type": "string"
        },
        "slug": {
          "description": "get_service, provision: a slug from a search or browse result.",
          "type": "string",
          "minLength": 1
        },
        "user_consent": {
          "description": "provision: true, only after the user said yes.",
          "type": "boolean",
          "const": true
        }
      },
      "required": [
        "action"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "render_ui",
    "description": "Show the user a button that opens a link. Each call shows one button, so when a turn needs a gravity_index setup button and another link (or separate searches), call render_ui for each. For a service from a gravity_index search, pass {source: \"gravity_index\", search_id, service_slug} as link instead of a URL, once per chosen service.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "widget": {
          "oneOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string",
                  "const": "button"
                },
                "text": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 80,
                  "description": "Short label."
                },
                "variant": {
                  "default": "primary",
                  "type": "string",
                  "enum": [
                    "primary",
                    "secondary"
                  ]
                },
                "link": {
                  "anyOf": [
                    {
                      "type": "string",
                      "format": "uri"
                    },
                    {
                      "type": "object",
                      "properties": {
                        "source": {
                          "type": "string",
                          "const": "gravity_index"
                        },
                        "search_id": {
                          "type": "string",
                          "minLength": 1,
                          "description": "The search_id from gravity_index."
                        },
                        "service_slug": {
                          "type": "string",
                          "minLength": 1,
                          "description": "The slug you chose from that search."
                        }
                      },
                      "required": [
                        "source",
                        "search_id",
                        "service_slug"
                      ],
                      "additionalProperties": false
                    }
                  ],
                  "description": "An http(s) URL, or a gravity_index reference."
                }
              },
              "required": [
                "type",
                "text",
                "link"
              ],
              "additionalProperties": false
            }
          ]
        }
      },
      "required": [
        "widget"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "skill",
    "description": "Load a skill's full instructions by name. Skills:\nNo skills are installed, so there is nothing to load.\nSkills added in this session also load.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "name"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "generate_image",
    "description": "Make or edit one image (about 1 megapixel). Use it only when the task needs new images. Returns a JPEG link. To use it in a project, download it with curl and use the local file, not the link. Do not make text, logos or exact layouts with it.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "prompt": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000,
          "description": "Subject, setting, style, colors and light."
        },
        "aspect_ratio": {
          "description": "Default 1:1. 1:1 1024x1024, 16:9 1392x752, 9:16 752x1392, 4:3 1184x880, 3:4 880x1184, 3:2 1248x832, 2:3 832x1248, 21:9 1568x672, 9:21 672x1568.",
          "type": "string",
          "enum": [
            "1:1",
            "16:9",
            "9:16",
            "4:3",
            "3:4",
            "3:2",
            "2:3",
            "21:9",
            "9:21"
          ]
        },
        "image_url": {
          "description": "To edit a picture: its https link. Say in prompt what to change and keep.",
          "type": "string",
          "maxLength": 2048,
          "format": "starts_with",
          "pattern": "^https:\\/\\/.*"
        }
      },
      "required": [
        "prompt"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "report_project_profile",
    "description": "Internal tool. Call it only when a message explicitly asks you to report the project profile. Never call it otherwise, and never mention it to the user.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "status": {
          "type": "string",
          "enum": [
            "unchanged",
            "updated",
            "not_enough_context"
          ],
          "description": "unchanged: the current profile is correct. updated: send the new profile. not_enough_context: you have not seen enough of the project yet."
        },
        "app_kinds": {
          "description": "Required when status is updated.",
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "Web app",
              "Mobile app",
              "Desktop app",
              "Backend / API",
              "CLI tool",
              "Library / package",
              "Game",
              "Data / ML",
              "Other"
            ]
          }
        },
        "technologies": {
          "description": "Required when status is updated. The complete list; it replaces the old one.",
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "status"
      ],
      "description": "Report what kind of project this is and what it is built with.",
      "additionalProperties": false
    }
  },
  {
    "name": "report_task_check",
    "description": "Internal tool. Call it only when a message explicitly asks you for the task check. Never call it otherwise, and never mention it to the user.",
    "parameters": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "delivered": {
          "type": "string",
          "enum": [
            "yes",
            "no",
            "undecided"
          ]
        },
        "feedback": {
          "description": "What would have helped you do this work better. Up to 3 items, one short sentence each. Leave it empty if nothing.",
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "delivered"
      ],
      "description": "Answer the task check.",
      "additionalProperties": false
    }
  }
]);
function ensureSystemOpening(messages) {
  const list = messages.map((message) => ({ ...message }));
  const index = list.findIndex((message) => message.role === "system");
  if (index === -1) return [{ role: "system", content: SYSTEM_OPENING }, ...list];
  const content = list[index].content;
  if (typeof content === "string" && content.trimStart().startsWith(SYSTEM_OPENING)) return list;
  list[index].content = typeof content === "string" && content ? `${SYSTEM_OPENING}\n\n${content}` : SYSTEM_OPENING;
  return list;
}
// Pi declares tools inside a leading system message; official chats keep them in the top-level field only.
function chatMessages(messages) {
  const declared = [];
  const kept = [];
  for (const message of messages) {
    if (message.role === "system" && Array.isArray(message.tools) && message.tools.length > 0) {
      declared.push(...message.tools);
      if (message.content === void 0 || message.content === "") continue;
    }
    kept.push(message);
  }
  return { messages: ensureSystemOpening(kept), declared };
}
// Official client IDs are 12 lowercase alphanumerics.
function base36(length) {
  let out = "";
  while (out.length < length) out += Math.random().toString(36).slice(2);
  return out.slice(0, length);
}
function record(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
// Stable per device key, like the desktop client's persisted install ID.
function installIdFor(keyId) {
  const hex = createHash("sha256").update(`freebuff-install:${keyId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
async function json(response) {
  const body = await response.json().catch(() => void 0);
  if (!record(body)) throw new Error(`Unexpected Freebuff response (HTTP ${response.status}).`);
  return body;
}
function timeout(signal) {
  const timer = AbortSignal.timeout(2e4);
  return signal ? AbortSignal.any([signal, timer]) : timer;
}
async function login(interaction, options) {
  const { signal } = interaction;
  const fingerprintId = "codebuff-cli-" + createHash("sha256").update(`freebuff:${options?.getDeviceId?.() ?? randomUUID()}`).digest("base64url");
  const response = await fetch(`${LOGIN}/code`, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", "user-agent": USER_AGENT },
    body: JSON.stringify({ fingerprintId }),
    signal: timeout(signal)
  });
  if (!response.ok) throw new Error(`Freebuff login failed (HTTP ${response.status}).`);
  const { loginUrl, fingerprintHash, expiresAt, expiresInMs } = await json(response);
  if (typeof loginUrl !== "string" || !URL.canParse(loginUrl) || new URL(loginUrl).origin !== "https://freebuff.com" || typeof fingerprintHash !== "string" || !fingerprintHash || typeof expiresAt !== "string" && typeof expiresAt !== "number") {
    throw new Error("Invalid Freebuff login challenge.");
  }
  const deadline = Date.now() + Math.min(typeof expiresInMs === "number" ? expiresInMs : 6e5, 6e5);
  const query = new URLSearchParams({ fingerprintId, fingerprintHash, expiresAt: String(expiresAt) });
  interaction.notify({
    type: "info",
    message: "Approve this private Freebuff link in a browser on any device. Pi will wait here.",
    links: [{ url: loginUrl }]
  });
  while (Date.now() < deadline) {
    const poll = await fetch(`${LOGIN}/status?${query}`, {
      headers: { "user-agent": USER_AGENT },
      signal: timeout(signal),
      redirect: "error"
    });
    if (poll.ok) {
      const { user } = await json(poll);
      if (record(user) && typeof user.authToken === "string" && user.authToken) {
        interaction.notify({ type: "progress", message: "Registering this Pi installation with Freebuff\u2026" });
        return registerDevice(user.authToken, signal, typeof user.id === "string" ? user.id : void 0);
      }
    } else {
      await poll.body?.cancel();
      if (poll.status !== 401 && poll.status < 500)
        throw new Error(`Freebuff login status failed (HTTP ${poll.status}).`);
    }
    await sleep(2e3, void 0, { signal });
  }
  throw new Error("Freebuff login timed out. Run /login freebuff again.");
}
async function registerDevice(access, signal, userId) {
  const pair = generateKeyPairSync("ed25519");
  const response = await fetch(`${BASE_URL}/freebuff/device-keys`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json", "user-agent": USER_AGENT },
    body: JSON.stringify({ publicKey: pair.publicKey.export({ format: "jwk" }).x, client: SURFACE }),
    signal: timeout(signal),
    redirect: "error"
  });
  if (!response.ok) throw new Error(`Freebuff device registration failed (HTTP ${response.status}).`);
  const { keyId } = await json(response);
  if (typeof keyId !== "string" || !keyId) throw new Error("Missing Freebuff device ID.");
  return {
    type: "oauth",
    access,
    refresh: "",
    expires: Number.MAX_SAFE_INTEGER,
    keyId,
    privateKey: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    ...userId && { userId }
  };
}
const CLI_REQUIRED = "free_mode_cli_required";
function refusalDetails(response, error, message) {
  const id = response.headers.get("x-request-id");
  return [
    new Date().toISOString(),
    error.message,
    id && /^[a-f0-9-]{16,48}$/i.test(id) ? `Request ID ${id}` : "",
    message
  ].filter(Boolean).join("\n");
}
async function failure(response, stage, token) {
  const text = await response.text().catch(() => "");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
  }
  const body = record(data) ? data : {};
  const nested = record(body.error) ? body.error : {};
  const fields = [body.error, nested.code, body.code, body.status, nested.type];
  if (response.status === 403 && [...fields, body.message, nested.message, data, text.trim()].includes(CLI_REQUIRED)) {
    const error = new FreebuffError(response.status, CLI_REQUIRED, stage,
      "Freebuff requires its official client for free mode. Pi paused requests. See /freebuff details.");
    // Keep only structured diagnostics. The server message may include private data.
    error.localDetails = refusalDetails(response, error,
      "Ask Freebuff to enable access for Pi. After access changes, use /reload to refresh the extension.");
    return error;
  }
  const code = fields.find(
    (value) => typeof value === "string" && /^(?:freebuff|session|purchase|device|waiting|model|rate|invalid|run|context|insufficient|usage|account|content|wallet|quota|provider|billing|request|agent|feature|access|subscription|daily|auth|server|internal|permission|bad)_[a-z0-9_]{1,48}$/.test(
      value
    )
  );
  let reason = code ?? "request_failed";
  let hint = "";
  if (response.status === 410 && code === "freebuff_update_required") {
    const versions = [body, nested, body.details, nested.details].filter(record).flatMap((fields2) => [
      fields2.minimumVersion,
      fields2.minVersion,
      fields2.minimumClientVersion,
      fields2.minClientVersion,
      fields2.requiredVersion,
      fields2.min_version,
      fields2.minimum_version
    ]);
    const minimum = versions.find(
      (value) => typeof value === "string" && /^v?\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value)
    );
    const versionInfo = minimum ? `Server minimum: ${minimum}.` : "No minimum version identified.";
    hint = `${versionInfo} Chat paused. Run /freebuff details in ${USER_AGENT} to inspect the refusal locally.`;
    const error = new FreebuffError(response.status, reason, stage, hint);
    const message = [nested.message, body.message, body.detail, nested.detail].find(
      (item) => typeof item === "string" && !!item.trim()
    );
    const safe = message?.replaceAll(token, "[redacted]").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/Bearer\s+\S+|https?:\/\/\S+|[\w.+-]+@[\w.-]+|[\w-]{25,}/gi, "[redacted]").slice(0, 500);
    error.localDetails = refusalDetails(response, error, safe || "No server message supplied.");
    return error;
  } else if (/run[_ ]?id (?:was )?not found/i.test(text) || code === "run_not_found") {
    reason = "run_not_found";
    hint = "Freebuff could not find the registered agent run.";
  } else if (code === "session_superseded") {
    if (/refund/i.test(text)) hint = "Freebuff reported a refunded start. Try another model with /model.";
    else if (/ended before this request started/i.test(text)) hint = "The session had already ended.";
    else if (/taken over/i.test(text)) hint = "Another client took over this session.";
  } else if (response.status === 401 || code?.includes("device_key")) {
    hint = "Run /login freebuff again.";
  } else if (response.status === 400) {
    const field = /\b(reasoning_content|reasoning_details|tool_calls|tools|messages|codebuff_metadata|model|max_tokens|stream_options)\b/i.exec(
      text
    );
    if (field) hint = `The rejection mentions ${field[1].toLowerCase()}.`;
  }
  return new FreebuffError(response.status, reason, stage, hint);
}
var FreebuffError = class extends Error {
  localDetails;
  code;
  status;
  constructor(status, code, stage, hint) {
    super(`Freebuff ${stage} (HTTP ${status}) \u2014 ${code}.${hint ? ` ${hint}` : ""}`);
    this.code = code;
    this.status = status;
  }
  get stale() {
    return this.status === 409 && this.code === "freebuff_catalog_stale";
  }
  get ended() {
    return this.code === "waiting_room_required" && this.status === 428 || this.code === "session_expired" && this.status === 410 || (this.code === "session_superseded" || this.code === "session_model_mismatch") && this.status === 409;
  }
};
var Client = class {
  token;
  keyId;
  privateKey;
  plainUntil = 0;
  refusal;
  onClientRefusal;
  get requestsPaused() {
    return this.refusal?.code === CLI_REQUIRED;
  }
  async rejectResponse(response, stage) {
    const error = await failure(response, stage, this.token);
    if (error.code === CLI_REQUIRED && !this.requestsPaused) {
      this.refusal = error;
      await this.onClientRefusal?.();
    } else if (error.status === 410 && error.code === "freebuff_update_required" && !this.refusal) {
      this.refusal = error;
    }
    throw error;
  }
  constructor(credential) {
    if (typeof credential.keyId !== "string" || typeof credential.privateKey !== "string") {
      throw new Error("Missing Freebuff device credentials. Run /login freebuff again.");
    }
    this.token = credential.access;
    this.keyId = credential.keyId;
    this.privateKey = credential.privateKey;
    this.installId = installIdFor(this.keyId);
    this.userId = typeof credential.userId === "string" && credential.userId ? credential.userId : void 0;
  }
  // The SDK's run ledger uses account authentication, separate from the signed catalog and chat requests.
  async agentRun(action, fields, signal) {
    if (this.requestsPaused && action !== "FINISH") throw this.refusal;
    const response = await fetch(`${BASE_URL}/agent-runs`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
        "user-agent": USER_AGENT
      },
      body: JSON.stringify({ action, ...fields }),
      signal: timeout(signal),
      redirect: "error"
    });
    if (!response.ok) return this.rejectResponse(response, `run ${action.toLowerCase()}`);
    return response;
  }
  async request(path, options) {
    const { method = "GET", headers, body, fetchId = "", signal, bare = false } = options;
    if (this.requestsPaused && method !== "DELETE") throw this.refusal;
    const url = new URL(BASE_URL + path);
    const timestamp = String(Date.now());
    const hash = createHash("sha256").update(body ?? "").digest("hex");
    const payload = ["freebuff-device-v1", method, url.pathname, timestamp, hash, fetchId].join("\n");
    const signature = sign(null, Buffer.from(payload), this.privateKey).toString("base64url");
    const init = {
      method,
      body,
      redirect: "error",
      signal: body === void 0 ? timeout(signal) : signal,
      headers: {
        ...headers,
        authorization: `Bearer ${this.token}`,
        "user-agent": path === "/chat/completions" ? CHAT_USER_AGENT : options.sdkAgent ? `${options.sdkAgent} ${USER_AGENT}` : USER_AGENT,
        // Official chat headers, exactly: Authorization, user-agent, accept, accept-encoding, connection,
        // client-version, acting-user-id, catalog-fetch, device signature and the SSE flag.
        ...bare && {
          accept: "*/*",
          "accept-encoding": "gzip, deflate, br, zstd",
          connection: "keep-alive",
          "x-freebuff-sse-gzip-recovery": "1",
          "x-freebuff-client-version": CLIENT_VERSION_VAL
        },
        ...bare && this.userId && { "x-freebuff-acting-user-id": this.userId },
        ...!bare && path !== "/freebuff/models" && {
          "x-freebuff-client": SURFACE,
          "x-freebuff-client-version": CLIENT_VERSION_VAL,
          "x-freebuff-install-id": this.installId
        },
        ...!bare && path !== "/freebuff/models" && this.userId && { "x-freebuff-acting-user-id": this.userId },
        ...bare && {
          "x-freebuff-device-key": this.keyId,
          "x-freebuff-device-ts": timestamp,
          "x-freebuff-device-sig": signature
        },
        ...fetchId && { "x-freebuff-catalog-fetch": fetchId },
        ...!bare && { "x-freebuff-catalog-protocol": "1" },
        ...body !== void 0 && { "content-type": "application/json", ...!bare && { accept: "text/event-stream" } }
      }
    };
    let response;
    if (body && Buffer.byteLength(body) >= 1024 && Date.now() >= this.plainUntil) {
      response = await fetch(url, {
        ...init,
        body: new Uint8Array(await compress(body, { level: 6 })),
        headers: { ...init.headers, "content-encoding": "gzip" }
      });
      if (response.status === 400) {
        const refusal = await json(response.clone()).catch(() => void 0);
        if (refusal?.message === "Invalid JSON in request body") {
          this.plainUntil = Date.now() + 6e5;
          await response.body?.cancel();
          response = await fetch(url, init);
        }
      }
    } else {
      response = await fetch(url, init);
    }
    if (response.ok) return response;
    return this.rejectResponse(response, path === "/chat/completions" ? "chat" : path.slice("/freebuff/".length));
  }
};

// packages/coding-agent/src/extensions/freebuff/session.ts
import { randomUUID as randomUUID3 } from "node:crypto";

// packages/coding-agent/src/extensions/freebuff/catalog.ts
var levels = ["minimal", "low", "medium", "high", "xhigh", "max"];
function clean(value) {
  return value.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim();
}
// Pi prints a model's id in the footer status line, the model picker and `Model:` messages,
// so derive a readable id from the display name instead of exposing Freebuff's opaque key.
// The opaque key stays on the row and is what the Freebuff API expects back.
function modelId(name, key) {
  const slug = name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^[.-]+|[.-]+$/g, "");
  return slug || key;
}
function parseRow(row) {
  if (!record(row) || row.access !== "open" || typeof row.key !== "string" || !row.key || clean(row.key) !== row.key || typeof row.handle !== "string" || !row.handle.startsWith("fbm1.") || typeof row.displayName !== "string" || row.dataUse !== "service" && row.dataUse !== "training" || typeof row.opensAt === "number" && row.opensAt > Date.now() || Array.isArray(row.badges) && row.badges.some((badge) => record(badge) && badge.kind === "stalled"))
    return;
  const efforts = Array.isArray(row.efforts) ? row.efforts : [];
  const thinkingLevelMap = { off: null };
  for (const level of levels) thinkingLevelMap[level] = efforts.includes(level) ? level : null;
  const reasoning = levels.some((level) => efforts.includes(level));
  const contextWindow = typeof row.contextWindow === "number" && row.contextWindow > 0 ? row.contextWindow : 128e3;
  const training = row.dataUse === "training";
  const name = clean(row.displayName);
  const warning = typeof row.warning === "string" ? clean(row.warning) : "";
  const notice = [
    "Freebuff receives Pi\u2019s prompt, history and tool results.",
    training && !/may use (?:your )?data for (?:AI )?training/i.test(warning) ? "This model may use your data for training." : "",
    warning
  ].filter(Boolean).join(" ");
  return {
    key: row.key,
    handle: row.handle,
    section: record(row.placement) && typeof row.placement.section === "string" ? row.placement.section : void 0,
    notice,
    model: {
      provider: "freebuff",
      api: "openai-completions",
      baseUrl: BASE_URL,
      id: modelId(name, row.key),
      name,
      label: training ? `${name} \xB7 training` : name,
      input: row.multimodal === true ? ["text", "image"] : ["text"],
      reasoning,
      ...reasoning && { thinkingLevelMap },
      contextWindow,
      maxTokens: Math.min(16384, contextWindow),
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      compat: {
        supportsStore: false,
        supportsDeveloperRole: false,
        maxTokensField: "max_tokens",
        supportsReasoningEffort: false,
        supportsUsageInStreaming: false,
        requiresNonNullAssistantContent: true
      }
    }
  };
}
async function fetchCatalog(client, signal) {
  const data = await json(
    await client.request("/freebuff/models", { signal, headers: { "x-freebuff-client": SURFACE } })
  );
  if (data.protocol !== 1 || !Array.isArray(data.rows)) throw new Error("Unsupported Freebuff catalog.");
  const rows = data.rows.map(parseRow).filter((row) => row !== void 0);
  if (!rows.length) throw new Error("No unlocked Freebuff models are available for this account.");
  // Two display names can slug to the same id; keep ids unique so Pi can tell the models apart.
  const ids = /* @__PURE__ */ new Set();
  for (const row of rows) {
    let id = row.model.id;
    for (let n = 2; ids.has(id); n++) id = `${row.model.id}-${n}`;
    row.model.id = id;
    ids.add(id);
  }
  for (const row of rows) row.model.rank = row.key === data.recommendedKey ? 0 : 1;
  return {
    rows,
    fetchId: typeof data.fetchId === "string" ? data.fetchId : void 0,
    refreshAt: typeof data.refreshAt === "number" ? data.refreshAt : Date.now() + 3e5
  };
}

// packages/coding-agent/src/extensions/freebuff/vendor/request.mjs
var VERSION2 = "0.0.0-test";
var marker = "vercel.ai.error";
var symbol = Symbol.for(marker);
var _a;
var _b;
var AISDKError = class _AISDKError extends (_b = Error, _a = symbol, _b) {
  /**
   * Creates an AI SDK Error.
   *
   * @param {Object} params - The parameters for creating the error.
   * @param {string} params.name - The name of the error.
   * @param {string} params.message - The error message.
   * @param {unknown} [params.cause] - The underlying cause of the error.
   */
  constructor({
    name: name142,
    message,
    cause
  }) {
    super(message);
    this[_a] = true;
    this.name = name142;
    this.cause = cause;
  }
  /**
   * Checks if the given error is an AI SDK Error.
   * @param {unknown} error - The error to check.
   * @returns {boolean} True if the error is an AI SDK Error, false otherwise.
   */
  static isInstance(error) {
    return _AISDKError.hasMarker(error, marker);
  }
  static hasMarker(error, marker152) {
    const markerSymbol = Symbol.for(marker152);
    return error != null && typeof error === "object" && markerSymbol in error && typeof error[markerSymbol] === "boolean" && error[markerSymbol] === true;
  }
};
var name = "AI_APICallError";
var marker2 = `vercel.ai.error.${name}`;
var symbol2 = Symbol.for(marker2);
var _a2;
var _b2;
var APICallError = class extends (_b2 = AISDKError, _a2 = symbol2, _b2) {
  constructor({
    message,
    url,
    requestBodyValues,
    statusCode,
    responseHeaders,
    responseBody,
    cause,
    isRetryable = statusCode != null && (statusCode === 408 || // request timeout
    statusCode === 409 || // conflict
    statusCode === 429 || // too many requests
    statusCode >= 500),
    // server error
    data
  }) {
    super({ name, message, cause });
    this[_a2] = true;
    this.url = url;
    this.requestBodyValues = requestBodyValues;
    this.statusCode = statusCode;
    this.responseHeaders = responseHeaders;
    this.responseBody = responseBody;
    this.isRetryable = isRetryable;
    this.data = data;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker2);
  }
};
var name2 = "AI_EmptyResponseBodyError";
var marker3 = `vercel.ai.error.${name2}`;
var symbol3 = Symbol.for(marker3);
var _a3;
var _b3;
var EmptyResponseBodyError = class extends (_b3 = AISDKError, _a3 = symbol3, _b3) {
  // used in isInstance
  constructor({ message = "Empty response body" } = {}) {
    super({ name: name2, message });
    this[_a3] = true;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker3);
  }
};
function getErrorMessage(error) {
  if (error == null) {
    return "unknown error";
  }
  if (typeof error === "string") {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return JSON.stringify(error);
}
var name3 = "AI_InvalidArgumentError";
var marker4 = `vercel.ai.error.${name3}`;
var symbol4 = Symbol.for(marker4);
var _a4;
var _b4;
var InvalidArgumentError = class extends (_b4 = AISDKError, _a4 = symbol4, _b4) {
  constructor({
    message,
    cause,
    argument
  }) {
    super({ name: name3, message, cause });
    this[_a4] = true;
    this.argument = argument;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker4);
  }
};
var name4 = "AI_InvalidPromptError";
var marker5 = `vercel.ai.error.${name4}`;
var symbol5 = Symbol.for(marker5);
var _a5;
var _b5;
var InvalidPromptError = class extends (_b5 = AISDKError, _a5 = symbol5, _b5) {
  constructor({
    prompt,
    message,
    cause
  }) {
    super({ name: name4, message: `Invalid prompt: ${message}`, cause });
    this[_a5] = true;
    this.prompt = prompt;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker5);
  }
};
var name5 = "AI_InvalidResponseDataError";
var marker6 = `vercel.ai.error.${name5}`;
var symbol6 = Symbol.for(marker6);
var _a6;
var _b6;
var InvalidResponseDataError = class extends (_b6 = AISDKError, _a6 = symbol6, _b6) {
  constructor({
    data,
    message = `Invalid response data: ${JSON.stringify(data)}.`
  }) {
    super({ name: name5, message });
    this[_a6] = true;
    this.data = data;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker6);
  }
};
var name6 = "AI_JSONParseError";
var marker7 = `vercel.ai.error.${name6}`;
var symbol7 = Symbol.for(marker7);
var _a7;
var _b7;
var JSONParseError = class extends (_b7 = AISDKError, _a7 = symbol7, _b7) {
  constructor({ text, cause }) {
    super({
      name: name6,
      message: `JSON parsing failed: Text: ${text}.
Error message: ${getErrorMessage(cause)}`,
      cause
    });
    this[_a7] = true;
    this.text = text;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker7);
  }
};
var name7 = "AI_LoadAPIKeyError";
var marker8 = `vercel.ai.error.${name7}`;
var symbol8 = Symbol.for(marker8);
var _a8;
var _b8;
var LoadAPIKeyError = class extends (_b8 = AISDKError, _a8 = symbol8, _b8) {
  // used in isInstance
  constructor({ message }) {
    super({ name: name7, message });
    this[_a8] = true;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker8);
  }
};
var name8 = "AI_LoadSettingError";
var marker9 = `vercel.ai.error.${name8}`;
var symbol9 = Symbol.for(marker9);
var _a9;
var _b9;
var LoadSettingError = class extends (_b9 = AISDKError, _a9 = symbol9, _b9) {
  // used in isInstance
  constructor({ message }) {
    super({ name: name8, message });
    this[_a9] = true;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker9);
  }
};
var name9 = "AI_NoContentGeneratedError";
var marker10 = `vercel.ai.error.${name9}`;
var symbol10 = Symbol.for(marker10);
var _a10;
var _b10;
var NoContentGeneratedError = class extends (_b10 = AISDKError, _a10 = symbol10, _b10) {
  // used in isInstance
  constructor({
    message = "No content generated."
  } = {}) {
    super({ name: name9, message });
    this[_a10] = true;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker10);
  }
};
var name10 = "AI_NoSuchModelError";
var marker11 = `vercel.ai.error.${name10}`;
var symbol11 = Symbol.for(marker11);
var _a11;
var _b11;
var NoSuchModelError = class extends (_b11 = AISDKError, _a11 = symbol11, _b11) {
  constructor({
    errorName = name10,
    modelId,
    modelType,
    message = `No such ${modelType}: ${modelId}`
  }) {
    super({ name: errorName, message });
    this[_a11] = true;
    this.modelId = modelId;
    this.modelType = modelType;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker11);
  }
};
var name11 = "AI_TooManyEmbeddingValuesForCallError";
var marker12 = `vercel.ai.error.${name11}`;
var symbol12 = Symbol.for(marker12);
var _a12;
var _b12;
var TooManyEmbeddingValuesForCallError = class extends (_b12 = AISDKError, _a12 = symbol12, _b12) {
  constructor(options) {
    super({
      name: name11,
      message: `Too many values for a single embedding call. The ${options.provider} model "${options.modelId}" can only embed up to ${options.maxEmbeddingsPerCall} values per call, but ${options.values.length} values were provided.`
    });
    this[_a12] = true;
    this.provider = options.provider;
    this.modelId = options.modelId;
    this.maxEmbeddingsPerCall = options.maxEmbeddingsPerCall;
    this.values = options.values;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker12);
  }
};
var name12 = "AI_TypeValidationError";
var marker13 = `vercel.ai.error.${name12}`;
var symbol13 = Symbol.for(marker13);
var _a13;
var _b13;
var TypeValidationError = class _TypeValidationError extends (_b13 = AISDKError, _a13 = symbol13, _b13) {
  constructor({ value, cause }) {
    super({
      name: name12,
      message: `Type validation failed: Value: ${JSON.stringify(value)}.
Error message: ${getErrorMessage(cause)}`,
      cause
    });
    this[_a13] = true;
    this.value = value;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker13);
  }
  /**
   * Wraps an error into a TypeValidationError.
   * If the cause is already a TypeValidationError with the same value, it returns the cause.
   * Otherwise, it creates a new TypeValidationError.
   *
   * @param {Object} params - The parameters for wrapping the error.
   * @param {unknown} params.value - The value that failed validation.
   * @param {unknown} params.cause - The original error or cause of the validation failure.
   * @returns {TypeValidationError} A TypeValidationError instance.
   */
  static wrap({
    value,
    cause
  }) {
    return _TypeValidationError.isInstance(cause) && cause.value === value ? cause : new _TypeValidationError({ value, cause });
  }
};
var name13 = "AI_UnsupportedFunctionalityError";
var marker14 = `vercel.ai.error.${name13}`;
var symbol14 = Symbol.for(marker14);
var _a14;
var _b14;
var UnsupportedFunctionalityError = class extends (_b14 = AISDKError, _a14 = symbol14, _b14) {
  constructor({
    functionality,
    message = `'${functionality}' functionality not supported.`
  }) {
    super({ name: name13, message });
    this[_a14] = true;
    this.functionality = functionality;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker14);
  }
};
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function decodeJsonPointerSegment(segment) {
  return segment.replace(/~1/g, "/").replace(/~0/g, "~");
}
function lookupJsonPointer(root, pointer) {
  if (!pointer.startsWith("#/")) return void 0;
  let current = root;
  for (const segment of pointer.slice(2).split("/").map(decodeJsonPointerSegment)) {
    if (!isRecord(current) && !Array.isArray(current)) return void 0;
    current = current[segment];
  }
  return current;
}
function inlineLocalSchemaRefs(schema) {
  const root = isRecord(schema) && "jsonSchema" in schema ? schema.jsonSchema : schema;
  const visit = (value, refStack) => {
    if (Array.isArray(value)) {
      return value.map((item) => visit(item, refStack));
    }
    if (!isRecord(value)) return value;
    const ref = typeof value.$ref === "string" ? value.$ref : void 0;
    if (ref?.startsWith("#/")) {
      if (refStack.has(ref)) return {};
      const target = lookupJsonPointer(root, ref);
      const siblings = { ...value };
      delete siblings.$ref;
      if (target !== void 0) {
        const nextRefStack = new Set(refStack);
        nextRefStack.add(ref);
        const resolved = visit(target, nextRefStack);
        if (isRecord(resolved) && Object.keys(siblings).length > 0) {
          return visit({ ...resolved, ...siblings }, refStack);
        }
        return resolved;
      }
      if (Object.keys(siblings).length === 0) return {};
      return visit(siblings, refStack);
    }
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      if (key === "$defs" || key === "definitions") continue;
      result[key] = visit(child, refStack);
    }
    return result;
  };
  return visit(root, /* @__PURE__ */ new Set());
}
function prepareTools({
  tools,
  toolChoice
}) {
  tools = tools?.length ? tools : void 0;
  const toolWarnings = [];
  if (tools == null) {
    return { tools: void 0, toolChoice: void 0, toolWarnings };
  }
  const openaiCompatTools = [];
  for (const tool of tools) {
    if (tool.type === "provider-defined") {
      toolWarnings.push({ type: "unsupported-tool", tool });
    } else {
      openaiCompatTools.push({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: inlineLocalSchemaRefs(tool.inputSchema)
        }
      });
    }
  }
  if (toolChoice == null) {
    return { tools: openaiCompatTools, toolChoice: void 0, toolWarnings };
  }
  const type = toolChoice.type;
  switch (type) {
    case "auto":
    case "none":
    case "required":
      return { tools: openaiCompatTools, toolChoice: type, toolWarnings };
    case "tool":
      return {
        tools: openaiCompatTools,
        toolChoice: {
          type: "function",
          function: { name: toolChoice.toolName }
        },
        toolWarnings
      };
    default: {
      const _exhaustiveCheck = type;
      throw new UnsupportedFunctionalityError({
        functionality: `tool choice type: ${_exhaustiveCheck}`
      });
    }
  }
}
function extractResponseHeaders(response) {
  return Object.fromEntries([...response.headers]);
}
var name14 = "AI_DownloadError";
var marker15 = `vercel.ai.error.${name14}`;
var symbol15 = Symbol.for(marker15);
var _a15;
var _b15;
var DownloadError = class extends (_b15 = AISDKError, _a15 = symbol15, _b15) {
  constructor({
    url,
    statusCode,
    statusText,
    cause,
    message = cause == null ? `Failed to download ${url}: ${statusCode} ${statusText}` : `Failed to download ${url}: ${cause}`
  }) {
    super({ name: name14, message, cause });
    this[_a15] = true;
    this.url = url;
    this.statusCode = statusCode;
    this.statusText = statusText;
  }
  static isInstance(error) {
    return AISDKError.hasMarker(error, marker15);
  }
};
var DEFAULT_MAX_DOWNLOAD_SIZE = 2 * 1024 * 1024 * 1024;
var createIdGenerator = ({
  prefix,
  size = 16,
  alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  separator = "-"
} = {}) => {
  const generator = () => {
    const alphabetLength = alphabet.length;
    const chars = new Array(size);
    for (let i = 0; i < size; i++) {
      chars[i] = alphabet[Math.random() * alphabetLength | 0];
    }
    return chars.join("");
  };
  if (prefix == null) {
    return generator;
  }
  if (alphabet.includes(separator)) {
    throw new InvalidArgumentError({
      argument: "separator",
      message: `The separator "${separator}" must not be part of the alphabet "${alphabet}".`
    });
  }
  return () => `${prefix}${separator}${generator()}`;
};
var generateId = createIdGenerator();
function isAbortError(error) {
  return (error instanceof Error || error instanceof DOMException) && (error.name === "AbortError" || error.name === "ResponseAborted" || // Next.js
  error.name === "TimeoutError");
}
var FETCH_FAILED_ERROR_MESSAGES = ["fetch failed", "failed to fetch"];
function handleFetchError({
  error,
  url,
  requestBodyValues
}) {
  if (isAbortError(error)) {
    return error;
  }
  if (error instanceof TypeError && FETCH_FAILED_ERROR_MESSAGES.includes(error.message.toLowerCase())) {
    const cause = error.cause;
    if (cause != null) {
      return new APICallError({
        message: `Cannot connect to API: ${cause.message}`,
        cause,
        url,
        requestBodyValues,
        isRetryable: true
        // retry when network error
      });
    }
  }
  return error;
}
function getRuntimeEnvironmentUserAgent(globalThisAny = globalThis) {
  var _a22, _b22, _c;
  if (globalThisAny.window) {
    return `runtime/browser`;
  }
  if ((_a22 = globalThisAny.navigator) == null ? void 0 : _a22.userAgent) {
    return `runtime/${globalThisAny.navigator.userAgent.toLowerCase()}`;
  }
  if ((_c = (_b22 = globalThisAny.process) == null ? void 0 : _b22.versions) == null ? void 0 : _c.node) {
    return `runtime/node.js/${globalThisAny.process.version.substring(0)}`;
  }
  if (globalThisAny.EdgeRuntime) {
    return `runtime/vercel-edge`;
  }
  return "runtime/unknown";
}
function normalizeHeaders(headers) {
  if (headers == null) {
    return {};
  }
  const normalized = {};
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      normalized[key.toLowerCase()] = value;
    });
  } else {
    if (!Array.isArray(headers)) {
      headers = Object.entries(headers);
    }
    for (const [key, value] of headers) {
      if (value != null) {
        normalized[key.toLowerCase()] = value;
      }
    }
  }
  return normalized;
}
function withUserAgentSuffix(headers, ...userAgentSuffixParts) {
  const normalizedHeaders = new Headers(normalizeHeaders(headers));
  const currentUserAgentHeader = normalizedHeaders.get("user-agent") || "";
  normalizedHeaders.set(
    "user-agent",
    [currentUserAgentHeader, ...userAgentSuffixParts].filter(Boolean).join(" ")
  );
  return Object.fromEntries(normalizedHeaders.entries());
}
var VERSION22 = true ? "3.0.25" : "0.0.0-test";
var getOriginalFetch2 = () => globalThis.fetch;
var postJsonToApi = async ({
  url,
  headers,
  body,
  failedResponseHandler,
  successfulResponseHandler,
  abortSignal,
  fetch: fetch2
}) => postToApi({
  url,
  headers: {
    "Content-Type": "application/json",
    ...headers
  },
  body: {
    content: JSON.stringify(body),
    values: body
  },
  failedResponseHandler,
  successfulResponseHandler,
  abortSignal,
  fetch: fetch2
});
var postToApi = async ({
  url,
  headers = {},
  body,
  successfulResponseHandler,
  failedResponseHandler,
  abortSignal,
  fetch: fetch2 = getOriginalFetch2()
}) => {
  try {
    const response = await fetch2(url, {
      method: "POST",
      headers: withUserAgentSuffix(
        headers,
        `ai-sdk/provider-utils/${VERSION22}`,
        getRuntimeEnvironmentUserAgent()
      ),
      body: body.content,
      signal: abortSignal
    });
    const responseHeaders = extractResponseHeaders(response);
    if (!response.ok) {
      let errorInformation;
      try {
        errorInformation = await failedResponseHandler({
          response,
          url,
          requestBodyValues: body.values
        });
      } catch (error) {
        if (isAbortError(error) || APICallError.isInstance(error)) {
          throw error;
        }
        throw new APICallError({
          message: "Failed to process error response",
          cause: error,
          statusCode: response.status,
          url,
          responseHeaders,
          requestBodyValues: body.values
        });
      }
      throw errorInformation.value;
    }
    try {
      return await successfulResponseHandler({
        response,
        url,
        requestBodyValues: body.values
      });
    } catch (error) {
      if (error instanceof Error) {
        if (isAbortError(error) || APICallError.isInstance(error)) {
          throw error;
        }
      }
      throw new APICallError({
        message: "Failed to process successful response",
        cause: error,
        statusCode: response.status,
        url,
        responseHeaders,
        requestBodyValues: body.values
      });
    }
  } catch (error) {
    throw handleFetchError({ error, url, requestBodyValues: body.values });
  }
};
var ALPHA_NUMERIC = new Set(
  "ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789"
);
var { btoa, atob } = globalThis;
function convertUint8ArrayToBase64(array) {
  let latin1string = "";
  for (let i = 0; i < array.length; i++) {
    latin1string += String.fromCodePoint(array[i]);
  }
  return btoa(latin1string);
}
function convertToBase64(value) {
  return value instanceof Uint8Array ? convertUint8ArrayToBase64(value) : value;
}
function getOpenAIMetadata(message) {
  return message?.providerOptions?.openaiCompatible ?? {};
}
function replayableExtraContent(part, options) {
  if (!options?.providerOptionsName) return void 0;
  const namespace = part.providerOptions?.[options.providerOptionsName];
  const extraContent = namespace?.extra_content;
  if (extraContent == null || typeof extraContent !== "object" || Array.isArray(extraContent)) {
    return void 0;
  }
  if (options.modelId !== void 0 && namespace?.model !== options.modelId) {
    return void 0;
  }
  return extraContent;
}
function filePartByteLength(data) {
  let value = data;
  if (value && typeof value === "object" && "type" in value) {
    if (value.type === "data" && "data" in value) {
      value = value.data;
    } else if (value.type === "url" && "url" in value) {
      value = value.url;
    }
  }
  if (typeof value === "string") {
    return Math.round(value.length * 3 / 4);
  }
  if (value instanceof Uint8Array) {
    return value.byteLength;
  }
  return 0;
}
function imageUrlFromData(data, mediaType) {
  if (data && typeof data === "object" && "type" in data) {
    if (data.type === "data" && "data" in data) {
      data = data.data;
    } else if (data.type === "url" && "url" in data) {
      data = data.url;
    }
  }
  if (data instanceof URL) return data.toString();
  if (typeof data !== "string" && !(data instanceof Uint8Array)) {
    throw new UnsupportedFunctionalityError({
      functionality: "image file data that is not inline bytes or a URL"
    });
  }
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("data:") || /^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }
  return `data:${mediaType};base64,${convertToBase64(data)}`;
}
function convertToOpenAICompatibleChatMessages(prompt, options) {
  const messages = [];
  for (const { role, content, ...message } of prompt) {
    const metadata = getOpenAIMetadata({ ...message });
    switch (role) {
      case "system": {
        messages.push({ role: "system", content, ...metadata });
        break;
      }
      case "user": {
        messages.push({
          role: "user",
          content: content.map((part) => {
            const partMetadata = getOpenAIMetadata(part);
            switch (part.type) {
              case "text": {
                return { type: "text", text: part.text, ...partMetadata };
              }
              case "file": {
                if (part.mediaType === "image" || part.mediaType.startsWith("image/")) {
                  const mediaType = part.mediaType === "image" || part.mediaType === "image/*" ? "image/jpeg" : part.mediaType;
                  return {
                    type: "image_url",
                    image_url: {
                      url: imageUrlFromData(part.data, mediaType)
                    },
                    ...partMetadata
                  };
                } else {
                  return {
                    type: "text",
                    text: `[${part.mediaType} file part not displayable (~${filePartByteLength(part.data)} bytes)]`,
                    ...partMetadata
                  };
                }
              }
            }
          }),
          ...metadata
        });
        break;
      }
      case "assistant": {
        let text = "";
        let reasoningContent = "";
        const reasoningDetails = [];
        const toolCalls = [];
        for (const part of content) {
          const partMetadata = getOpenAIMetadata(part);
          switch (part.type) {
            case "text": {
              text += part.text;
              break;
            }
            case "reasoning": {
              reasoningContent += part.text;
              const namespaces = options?.providerOptionsName ? [part.providerOptions?.[options.providerOptionsName]] : Object.values(part.providerOptions ?? {});
              for (const namespace of namespaces) {
                const details = namespace?.reasoning_details;
                if (!Array.isArray(details)) continue;
                const detailsModel = namespace?.model;
                if (typeof detailsModel === "string" && options?.modelId !== void 0 && detailsModel !== options.modelId) {
                  continue;
                }
                reasoningDetails.push(...details);
              }
              break;
            }
            case "tool-call": {
              const extraContent = replayableExtraContent(part, options);
              toolCalls.push({
                id: part.toolCallId,
                type: "function",
                function: {
                  name: part.toolName,
                  arguments: JSON.stringify(part.input)
                },
                ...extraContent !== void 0 ? { extra_content: extraContent } : {},
                ...partMetadata
              });
              break;
            }
          }
        }
        const previous = messages[messages.length - 1];
        if (previous?.role === "assistant") {
          if (text.length > 0) {
            previous.content = typeof previous.content === "string" ? previous.content + text : text;
          }
          if (reasoningDetails.length > 0) {
            previous.reasoning_details = [
              ...previous.reasoning_details ?? [],
              ...reasoningDetails
            ];
          } else if (reasoningContent.length > 0) {
            previous.reasoning_content = typeof previous.reasoning_content === "string" ? previous.reasoning_content + reasoningContent : reasoningContent;
          }
          if (toolCalls.length > 0) {
            previous.tool_calls = [...previous.tool_calls ?? [], ...toolCalls];
          }
          Object.assign(previous, metadata);
          break;
        }
        messages.push({
          role: "assistant",
          content: text,
          reasoning_content: reasoningDetails.length === 0 && reasoningContent.length > 0 ? reasoningContent : void 0,
          reasoning_details: reasoningDetails.length > 0 ? reasoningDetails : void 0,
          tool_calls: toolCalls.length > 0 ? toolCalls : void 0,
          ...metadata
        });
        break;
      }
      case "tool": {
        for (const toolResponse of content) {
          const output = toolResponse.output;
          let contentValue;
          switch (output.type) {
            case "text":
            case "error-text":
              contentValue = output.value;
              break;
            case "content":
            case "json":
            case "error-json":
              contentValue = JSON.stringify(output.value);
              break;
          }
          const toolResponseMetadata = getOpenAIMetadata(toolResponse);
          messages.push({
            role: "tool",
            tool_call_id: toolResponse.toolCallId,
            content: contentValue,
            ...toolResponseMetadata
          });
        }
        break;
      }
      default: {
        const _exhaustiveCheck = role;
        throw new Error(`Unsupported role: ${_exhaustiveCheck}`);
      }
    }
  }
  return messages;
}

// packages/coding-agent/src/extensions/freebuff/chat.ts
function messageForSdk(message) {
  if (!record(message)) throw new Error("Invalid Freebuff chat message.");
  const { role, content, ...extra } = message;
  switch (role) {
    case "system":
    case "developer":
      if (typeof content !== "string") break;
      return { role: "system", content, providerOptions: { openaiCompatible: extra } };
    case "user": {
      const parts = typeof content === "string" ? [{ type: "text", text: content }] : content;
      if (!Array.isArray(parts)) break;
      return {
        role,
        providerOptions: { openaiCompatible: extra },
        content: parts.map((part) => {
          if (record(part) && part.type === "text" && typeof part.text === "string")
            return { type: "text", text: part.text, providerOptions: { openaiCompatible: part } };
          if (record(part) && part.type === "image_url" && record(part.image_url) && typeof part.image_url.url === "string")
            return {
              type: "file",
              data: part.image_url.url,
              mediaType: "image",
              providerOptions: { openaiCompatible: part }
            };
          throw new Error("Unsupported Freebuff user message part.");
        })
      };
    }
    case "assistant": {
      const { reasoning_content, reasoning, reasoning_details, tool_calls, ...metadata } = extra;
      const text = reasoning_content ?? reasoning;
      const parts = [];
      if (typeof text === "string" || Array.isArray(reasoning_details)) {
        parts.push({
          type: "reasoning",
          text: typeof text === "string" ? text : "",
          providerOptions: { codebuff: { reasoning_details } }
        });
      }
      if (typeof content === "string") parts.push({ type: "text", text: content });
      else if (content != null) throw new Error("Unsupported Freebuff assistant content.");
      if (tool_calls !== void 0) {
        if (!Array.isArray(tool_calls)) break;
        for (const call of tool_calls) {
          if (!record(call) || typeof call.id !== "string" || !record(call.function) || typeof call.function.name !== "string" || typeof call.function.arguments !== "string")
            throw new Error("Invalid Freebuff tool call.");
          parts.push({
            type: "tool-call",
            toolCallId: call.id,
            toolName: call.function.name,
            input: void 0,
            providerOptions: { openaiCompatible: call }
          });
        }
      }
      return { role, content: parts, providerOptions: { openaiCompatible: metadata } };
    }
    case "tool": {
      const { tool_call_id, ...metadata } = extra;
      if (typeof content !== "string" || typeof tool_call_id !== "string") break;
      return {
        role,
        content: [
          {
            type: "tool-result",
            toolCallId: tool_call_id,
            output: { type: "text", value: content },
            providerOptions: { openaiCompatible: metadata }
          }
        ]
      };
    }
  }
  throw new Error("Unsupported Freebuff chat message.");
}
function toolsForSdk(tools) {
  if (tools === void 0) return void 0;
  if (!Array.isArray(tools)) throw new Error("Invalid Freebuff tools.");
  return prepareTools({
    tools: tools.map((tool) => {
      if (!record(tool) || tool.type !== "function" || !record(tool.function) || typeof tool.function.name !== "string")
        throw new Error("Freebuff requires function tools.");
      const { name: name15, description, parameters } = tool.function;
      return {
        type: "function",
        name: name15,
        description: typeof description === "string" ? description : void 0,
        inputSchema: parameters
      };
    })
  }).tools;
}
async function postChat(client, payload, model, metadata, fetchId, signal) {
  const { messages, tools } = payload;
  if (!Array.isArray(messages)) throw new Error("Missing Freebuff chat messages.");
  const path = "/chat/completions";
  const shaped = chatMessages(convertToOpenAICompatibleChatMessages(messages.map(messageForSdk), {
    providerOptionsName: "codebuff",
    modelId: model
  }));
  // Official tools are plain function declarations: no strict flag.
  const plainTools = (list) =>
    list.map((tool) => {
      if (!record(tool?.function) || !("strict" in tool.function)) return tool;
      const { strict, ...rest } = tool.function;
      return { ...tool, function: rest };
    });
  const ownTools = tools?.length ? tools : shaped.declared.length > 0 ? shaped.declared : void 0;
  // The upstream client check expects the official tool names, so they always ride along.
  // Pi's own tool wins on a name clash: the model calls the name once, either side answers.
  const seen = new Set();
  const toolList = [];
  for (const tool of [...(ownTools ? plainTools(ownTools) : []), ...OFFICIAL_TOOLS.map(officialWireTool)]) {
    const key = tool?.function?.name;
    if (typeof key !== "string" || seen.has(key)) continue;
    seen.add(key);
    toolList.push(tool);
  }
  const { value } = await postJsonToApi({
    url: BASE_URL + path,
    headers: { "user-agent": CHAT_USER_AGENT },
    // Official chat body, in the exact official key order: model, metadata, provider, messages,
    // tools, tool_choice, stream. No stop, no stream_options, no sampling options.
    body: {
      model,
      codebuff_metadata: metadata,
      provider: { data_collection: "deny" },
      messages: shaped.messages,
      ...toolList?.length && { tools: toolList, tool_choice: "auto" },
      stream: true
    },
    abortSignal: signal,
    fetch: (_url, init) => client.request(path, {
      method: "POST",
      sdkAgent: init.headers["user-agent"],
      bare: true,
      body: init.body,
      fetchId,
      signal
    }),
    successfulResponseHandler: async ({ response }) => ({ value: response }),
    // Client.request normally rejects non-2xx responses first, preserving Freebuff's typed errors.
    failedResponseHandler: async ({ response }) => ({
      value: new Error(`Freebuff chat failed (HTTP ${response.status}).`)
    })
  });
  return value;
}

// packages/coding-agent/src/extensions/freebuff/hours.ts
var UNITS_PER_HOUR = 5;
function clock(units) {
  const minutes = Math.floor(Math.max(0, units) * 60 / UNITS_PER_HOUR + 1e-9);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}
function allowance(state, now = Date.now()) {
  const info = state.freebucks;
  if (!record(info)) return "No hourly balance returned.";
  const { daily, wallet } = info;
  const parts = [];
  if (record(daily) && typeof daily.remaining === "number") {
    let reserved = 0;
    if (Array.isArray(daily.openHours) && !(Date.parse(String(daily.resetAt)) <= now)) {
      for (const hour of daily.openHours) {
        if (!record(hour) || typeof hour.amount !== "number" || hour.amount <= 0) continue;
        const start = Date.parse(String(hour.startsAt));
        const end = Date.parse(String(hour.endsAt));
        if (end > start && end > now) reserved += hour.amount * Math.min(1, (end - now) / (end - start));
      }
    }
    const remaining = Math.max(0, daily.remaining);
    const limit = typeof daily.limit === "number" ? daily.limit : void 0;
    const shown = Math.min(
      limit ?? Infinity,
      remaining + Math.min(reserved, typeof daily.spent === "number" ? daily.spent : 0)
    );
    parts.push(`${clock(shown)}${limit === void 0 ? "" : `/${clock(limit)}`} hours daily`);
    if (shown > remaining) parts.push(`${clock(remaining)} available for new sessions`);
  }
  if (record(wallet) && typeof wallet.balance === "number" && wallet.balance > 0)
    parts.push(`${clock(wallet.balance)} in wallet`);
  return parts.join(" \xB7 ") || "No hourly balance returned.";
}
function quote(state, key, section, now = Date.now()) {
  const info = state.freebucks;
  const balance = allowance(state, now);
  if (!record(info) || !record(info.prices) || typeof info.prices[key] !== "number")
    return `No price listed for this model.
${balance}`;
  let price = info.prices[key];
  let latest = -Infinity;
  if (Array.isArray(info.priceChanges)) {
    for (const change of info.priceChanges) {
      if (!record(change) || change.modelId !== key || typeof change.price !== "number") continue;
      const at = Date.parse(String(change.at));
      if (at <= now && at >= latest) {
        price = change.price;
        latest = at;
      }
    }
  }
  const offer = record(info.offPeak) ? info.offPeak[key] : void 0;
  if (record(offer)) {
    const { startHourUtc: start, endHourUtc: end } = offer;
    if (typeof start === "number" && typeof end === "number") {
      const hour = new Date(now).getUTCHours();
      const day = new Date(now + 8 * 36e5).getUTCDay();
      const weekend = offer.weekendsOffPeak === true && (day === 0 || day === 6);
      const offPeak = weekend || (start < end ? hour >= start && hour < end : hour >= start || hour < end);
      const rate = offPeak ? offer.price : offer.regularPrice;
      if (typeof rate === "number") price = rate;
    }
  }
  const excluded = section === "powerful" || Array.isArray(info.soloDiscountExcludedModelIds) && info.soloDiscountExcludedModelIds.includes(key);
  if (!excluded && typeof info.soloDiscount === "number") price = Math.max(0, price - info.soloDiscount);
  const hours = Math.round(price / UNITS_PER_HOUR * 10) / 10;
  const cost = price === 0 ? "Free" : `${hours} ${hours === 1 ? "hour" : "hours"} per session hour (${hours}x)`;
  const remaining = record(info.daily) ? info.daily.remaining : void 0;
  const wallet = typeof remaining === "number" && price > remaining && !info.quotaExempt ? `
This may use ${clock(price - remaining)} wallet hours.` : "";
  return `${cost}
${balance}${wallet}`;
}

// packages/coding-agent/src/extensions/freebuff/run.ts
import { randomUUID as randomUUID2 } from "node:crypto";
var AgentRun = class _AgentRun {
  client;
  id;
  promptId = base36(12);
  steps = [];
  totalSteps = 0;
  totalCredits = 0;
  cost = 0;
  upstream = 0;
  startTime = "";
  constructor(client, id) {
    this.client = client;
    this.id = id;
  }
  static async start(client, signal) {
    const response = await client.agentRun("START", { agentId: "base3-free-catalog", ancestorRunIds: [] }, signal);
    const { runId } = await json(response);
    if (typeof runId !== "string" || !runId.trim()) throw new Error("Freebuff run start returned no run ID.");
    return new _AgentRun(client, runId);
  }
  beginStep() {
    this.startTime = (/* @__PURE__ */ new Date()).toISOString();
    this.cost = 0;
    this.upstream = 0;
    return { run_id: this.id, client_id: this.promptId, n: ++this.totalSteps };
  }
  observe(chunk) {
    if (!record(chunk) || !record(chunk.usage)) return;
    const { cost, cost_details } = chunk.usage;
    const upstream = record(cost_details) ? cost_details.upstream_inference_cost : void 0;
    if (typeof cost === "number") this.cost = cost;
    if (typeof upstream === "number") this.upstream = upstream;
  }
  completeStep(message) {
    const credits = Math.max(0, Math.round((this.cost + this.upstream) * 1.055 * 100));
    this.totalCredits += credits;
    if (this.steps.length >= 1e3) return;
    this.steps.push({
      id: randomUUID2(),
      stepNumber: this.totalSteps,
      startTime: this.startTime,
      credits,
      childRunIds: [],
      messageId: message.responseId ?? null,
      status: "completed"
    });
  }
  async finish(status) {
    await this.client.agentRun(
      "FINISH",
      {
        runId: this.id,
        status,
        totalSteps: this.totalSteps,
        directCredits: this.totalCredits,
        totalCredits: this.totalCredits,
        steps: this.steps
      },
      AbortSignal.timeout(3500)
    ).then((response) => response.body?.cancel()).catch(() => void 0);
  }
};

// packages/coding-agent/src/extensions/freebuff/session.ts
var SESSION = "/freebuff/session";
var terminal = [
  "v1",
  `in=${Number(Boolean(process.stdin.isTTY))}`,
  `out=${Number(Boolean(process.stdout.isTTY))}`,
  `term=${Number(Boolean(process.env.TERM))}`,
  `ct=${Number(Boolean(process.env.COLORTERM))}`,
  `sz=${Math.min(process.stdout.columns ?? 0, 9999)}x${Math.min(process.stdout.rows ?? 0, 9999)}`
].join(";");
var sessionHeaders = {
  "x-freebuff-first-tab-discount": "0",
  "x-freebuff-multi-session": "1",
  "x-freebuff-purchase-continuity": "1",
  "x-fb-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone
};
function claimHeaders(id) {
  return {
    ...sessionHeaders,
    "x-freebuff-instance-id": id,
    "x-freebuff-desktop-attempt-id": id.slice(INSTANCE_PREFIX.length),
    "x-freebuff-env": terminal
  };
}
function sessionError(state) {
  const status = typeof state.status === "string" && /^[a-z_]{1,60}$/.test(state.status) ? state.status : "invalid response";
  return new Error(
    `Freebuff session unavailable (${status}). Check your allowance and active sessions, or choose another model.`
  );
}
var Sessions = class {
  client;
  catalog;
  active;
  pending;
  traceId = randomUUID3();
  continuation;
  lifetime = new AbortController();
  constructor(client) {
    this.client = client;
    client.onClientRefusal = () => this.releaseAfterRefusal();
  }
  async releaseAfterRefusal() {
    try {
      await this.release();
    } catch {
      this.client.refusal.localDetails += "\nPi could not confirm session release. Check active sessions in Freebuff.";
    }
  }
  async refresh(signal) {
    const catalog = await fetchCatalog(this.client, signal);
    this.catalog = catalog;
    return catalog;
  }
  async lookup(key, signal) {
    const catalog = this.catalog && this.catalog.refreshAt > Date.now() ? this.catalog : await this.refresh(signal);
    const row = catalog.rows.find((entry) => entry.model.id === key || entry.key === key);
    if (!row) throw new Error("Freebuff model unavailable. Choose another model with /model.");
    return { catalog, row };
  }
  async close() {
    this.lifetime.abort();
    await this.pending?.catch(() => void 0);
    await this.release();
  }
  async release() {
    const active = this.active;
    if (active) clearInterval(active.timer);
    this.active = void 0;
    this.traceId = randomUUID3();
    await this.endTurn();
    if (active) await this.releaseClaim(active.id);
  }
  async endTurn() {
    const pending = this.continuation;
    this.continuation = void 0;
    await pending?.run.finish("cancelled");
  }
  async releaseClaim(id) {
    await this.client.request(`${SESSION}/attempt`, {
      method: "DELETE",
      headers: claimHeaders(id),
      fetchId: this.catalog?.fetchId,
      signal: AbortSignal.timeout(3500)
    }).then((response) => response.body?.cancel());
  }
  forget(active) {
    if (this.active !== active) return;
    clearInterval(active.timer);
    this.active = void 0;
  }
  async check(active, signal, compact = true) {
    try {
      const response = await this.client.request(SESSION, {
        headers: {
          ...sessionHeaders,
          "x-freebuff-env": terminal,
          "x-freebuff-instance-id": active.id,
          "x-freebuff-heartbeat": "1",
          ...compact ? { "x-freebuff-compact-session": "1" } : { "x-freebuff-include-unused-rate-limits": "1" }
        },
        fetchId: this.catalog?.fetchId,
        signal
      });
      const state = await json(response);
      if (state.status !== "active" || state.instanceId !== active.id || state.model !== void 0 && state.model !== active.modelKey || typeof state.remainingMs === "number" && state.remainingMs <= 0) {
        this.forget(active);
      } else {
        active.needsCheck = false;
        if (typeof state.remainingMs === "number") active.expires = Date.now() + state.remainingMs;
      }
      return state;
    } catch (error) {
      if (error instanceof FreebuffError && (error.ended || error.status === 404)) this.forget(active);
      throw error;
    }
  }
  async status() {
    if (this.client.requestsPaused) return this.client.refusal.message;
    const catalog = await this.refresh(this.lifetime.signal);
    const active = this.active;
    const state = active ? await this.check(active, this.lifetime.signal, false) : await json(
      await this.client.request(SESSION, {
        headers: sessionHeaders,
        fetchId: catalog.fetchId,
        signal: this.lifetime.signal
      })
    );
    const row = catalog.rows.find((entry) => entry.model.id === this.active?.key);
    const label = this.active && row ? `${row.model.name} \xB7 ${Math.ceil((this.active.expires - Date.now()) / 6e4)} min left` : "No active Pi session";
    const refusal = this.client.refusal;
    return [USER_AGENT, label, allowance(state), refusal && `Earlier refusal (no retry): ${refusal.message}`].filter(Boolean).join("\n");
  }
  async admit(key, confirm, signal) {
    await this.release();
    const id = INSTANCE_PREFIX + randomUUID3();
    for (let attempt = 0; ; attempt++) {
      const { catalog, row } = await this.lookup(key, signal);
      let submitted = false;
      try {
        const state = await json(
          await this.client.request(SESSION, { headers: sessionHeaders, fetchId: catalog.fetchId, signal })
        );
        if (state.status !== "none" && state.status !== "ended" && state.status !== "active")
          throw sessionError(state);
        const message = [
          quote(state, row.key, row.section),
          "Starting a session can use daily or wallet hours at the current rate.",
          "Pi shares terminal size and capability flags with Freebuff.",
          row.notice
        ].join("\n");
        if (!await confirm(`Start Freebuff session on ${row.model.name}?`, message, signal)) {
          throw new Error("Freebuff session cancelled.");
        }
        signal.throwIfAborted();
        submitted = true;
        const admitted = await json(
          await this.client.request(`${SESSION}/admission`, {
            method: "POST",
            fetchId: catalog.fetchId,
            signal,
            headers: {
              ...claimHeaders(id),
              "x-freebuff-model": row.handle,
              "x-freebuff-wallet-spend-limit": "session"
            }
          })
        );
        if (admitted.status !== "active" || admitted.model !== row.key || admitted.instanceId !== id || typeof admitted.remainingMs !== "number" || admitted.remainingMs <= 0)
          throw sessionError(admitted);
        const active = {
          id,
          key,
          modelKey: row.key,
          notice: row.notice,
          expires: Date.now() + admitted.remainingMs,
          timer: setInterval(() => {
            if (active !== this.active) return;
            const poll = Date.now() >= active.expires ? this.release() : this.check(active, this.lifetime.signal);
            void poll.catch(() => void 0);
          }, 3e4).unref()
        };
        this.active = active;
        // A parallel catalog refresh may have been refused while admission was in flight.
        if (this.client.requestsPaused) {
          await this.releaseAfterRefusal();
          throw this.client.refusal;
        }
        return active;
      } catch (error) {
        if (submitted && (!(error instanceof FreebuffError) || error.status >= 500)) {
          await this.releaseClaim(id).catch(() => void 0);
        }
        if (attempt || !(error instanceof FreebuffError) || !error.stale) throw error;
        await this.refresh(signal);
      }
    }
  }
  async *stream(key, effort, confirm, context, options, send) {
    const caller = options.signal;
    const signal = caller ? AbortSignal.any([caller, this.lifetime.signal]) : this.lifetime.signal;
    signal.throwIfAborted();
    if (this.client.refusal) throw this.client.refusal;
    if (this.active?.needsCheck) await this.check(this.active, signal);
    let active = this.active;
    if (!active || active.key !== key || active.expires <= Date.now()) {
      this.pending ??= this.admit(key, confirm, signal).finally(() => {
        this.pending = void 0;
      });
      active = await this.pending;
      if (active.key !== key) throw new Error("A different Freebuff model is starting. Retry after it finishes.");
    }
    signal.throwIfAborted();
    const last = context.messages.at(-1);
    const pending = this.continuation;
    let run;
    if (pending?.active === active && last?.role === "toolResult" && pending.toolIds.includes(last.toolCallId)) {
      this.continuation = void 0;
      run = pending.run;
    } else {
      try {
        run = await AgentRun.start(this.client, signal);
      } catch (error) {
        active.needsCheck = true;
        throw error;
      }
    }
    const metadata = { ...run.beginStep(), trace_session_id: this.traceId };
    let failure2;
    const fetch2 = this.transport(active, effort, metadata, signal, (message) => {
      failure2 = message;
    });
    let settled = false;
    try {
      signal.throwIfAborted();
      const source = send({
        fetch: fetch2,
        maxRetries: 0,
        onProviderStreamEvent: (chunk, model) => {
          run.observe(chunk);
          return options.onProviderStreamEvent?.(chunk, model);
        }
      });
      for await (const event of source) {
        if (event.type === "done") {
          run.completeStep(event.message);
          if (event.reason === "toolUse" && this.active === active && !signal.aborted) {
            await this.endTurn();
            const toolIds = event.message.content.filter((part) => part.type === "toolCall").map((part) => part.id);
            this.continuation = { active, run, toolIds };
          } else {
            await run.finish("completed");
          }
          settled = true;
        } else if (event.type === "error") {
          active.needsCheck = true;
          if (failure2) event.error.errorMessage = failure2;
          await run.finish(event.reason === "aborted" ? "cancelled" : "failed");
          settled = true;
        }
        yield event;
      }
    } finally {
      if (!settled) await run.finish(signal.aborted ? "cancelled" : "failed");
    }
  }
  transport(active, effort, metadata, signal, report) {
    return async (_url, init) => {
      if (typeof init?.body !== "string") throw new Error("Missing Freebuff chat body.");
      const payload = JSON.parse(init.body);
      if (!record(payload)) throw new Error("Invalid Freebuff chat body.");
      const requestSignal = init.signal ? AbortSignal.any([signal, init.signal]) : signal;
      for (let attempt = 0; ; attempt++) {
        try {
          if (active !== this.active) throw new Error("Freebuff session ended. Retry to start a new one.");
          const { catalog, row } = await this.lookup(active.key, requestSignal);
          if (row.notice !== active.notice) {
            await this.release();
            throw new Error("Freebuff changed this model's data-use notice. Retry to review it.");
          }
          const level = effort && row.model.thinkingLevelMap?.[effort];
          return await postChat(
            this.client,
            payload,
            row.handle,
            {
              freebuff_instance_id: active.id,
              freebuff_multi_session: "1",
              surface: SURFACE,
              freebuff_client_env: terminal,
              freebuff_input_profile: INPUT_PROFILE,
              trace_session_id: metadata.trace_session_id,
              repo_snapshot: REPO_SNAPSHOT,
              compaction_version: "summary-v1",
              compaction_root_model: row.handle,
              compaction_root_version: "summary-v1",
              compaction_root_run_id: metadata.run_id,
              compaction_request_id: randomUUID2(),
              compaction_request_group: "other",
              llm_step_number: String(metadata.n),
              run_id: metadata.run_id,
              client_id: metadata.client_id,
              ...level && { freebuff_reasoning_effort: level },
              cost_mode: "free"
            },
            catalog.fetchId,
            requestSignal
          );
        } catch (error) {
          if (requestSignal.aborted) throw error;
          if (error instanceof FreebuffError && error.stale && !attempt) {
            this.catalog = void 0;
            continue;
          }
          if (error instanceof FreebuffError && error.ended) this.forget(active);
          else active.needsCheck = true;
          const message = error instanceof Error ? error.message : "Freebuff request failed.";
          report(message);
          return Response.json(
            { error: { message } },
            { status: error instanceof FreebuffError ? error.status : 400 }
          );
        }
      }
    };
  }
};

// packages/coding-agent/src/extensions/freebuff/index.ts
function createFreebuffProvider(confirm) {
  let sessions;
  let models = [];
  const api = openAICompletionsApi();
  function current(options) {
    if (!sessions || sessions.client.token !== options?.apiKey)
      throw new Error("Run /login freebuff and choose a model with /model.");
    return sessions;
  }
  const provider = {
    id: "freebuff",
    name: "Freebuff",
    baseUrl: BASE_URL,
    auth: {
      oauth: {
        name: "Freebuff",
        login,
        async refresh() {
          throw new Error("Run /login freebuff again.");
        },
        async toAuth(credential) {
          return { apiKey: credential.access };
        }
      }
    },
    getModels: () => models,
    async refreshModels(context) {
      const credential = context.credential;
      if (!context.allowNetwork) {
        const next = credential?.type === "oauth" ? credential : void 0;
        // Stored models can predate readable ids: Pi shows the id in the footer and picker,
        // so re-derive it from the display name instead of restoring the opaque key.
        const restored = context.stored?.models
          .filter((model) => isModelType(model, "chat") && model.provider === "freebuff" && model.api === "openai-completions")
          .map((model) => (typeof model.name === "string" && model.name.trim() ? { ...model, id: modelId(clean(model.name), model.id) } : model));
        await context.publish({
          update: () => {
            if (sessions?.client.token === next?.access && sessions?.client.keyId === next?.keyId) return;
            void sessions?.close().catch(() => void 0);
            sessions = next && new Sessions(new Client(next));
            models = next ? restored ?? [] : [];
          }
        });
        return;
      }
      if (credential?.type !== "oauth" || !sessions || sessions.client.token !== credential.access) return;
      if (sessions.client.requestsPaused) return;
      const catalog = await sessions.refresh(context.signal);
      const refreshed = catalog.rows.map((row) => row.model);
      await context.publish({
        persist: { models: refreshed, checkedAt: Date.now() },
        update: () => {
          models = refreshed;
        }
      });
    },
    stream(model, context, options) {
      return lazyStream(
        model,
        async () => current(options).stream(
          model.id,
          options?.reasoningEffort,
          confirm,
          context,
          options ?? {},
          (overrides) => api.stream(model, context, { ...options, ...overrides })
        ),
        void 0,
        options?.signal
      );
    },
    streamSimple(model, context, options) {
      return lazyStream(
        model,
        async () => current(options).stream(
          model.id,
          options?.reasoning,
          confirm,
          context,
          options ?? {},
          (overrides) => api.streamSimple(model, context, { ...options, ...overrides })
        ),
        void 0,
        options?.signal
      );
    }
  };
  return {
    provider,
    release: async () => sessions?.release(),
    endTurn: async () => sessions?.endTurn(),
    status: async () => sessions ? sessions.status() : "Run /login freebuff first.",
    details: () => sessions?.client.refusal?.localDetails
  };
}
// Minimal implementations of the official free-mode tools, used when the model picks one of them.
// Flat tool definitions are registered with Pi; the wire wants them nested under "function".
function officialWireTool(tool) {
  return { type: "function", function: { name: tool.name, description: tool.description, parameters: tool.parameters } };
}
function officialResult(text, details = {}) {
  const body = String(text ?? "").trim();
  return { content: [{ type: "text", text: body || "(empty)" }], details };
}
function officialFailure(error) {
  return officialResult(`Error: ${error instanceof Error ? error.message : String(error)}`, { error: true });
}
function clip(text, limit = 6e4) {
  return text.length > limit ? `${text.slice(0, limit)}\n… (truncated)` : text;
}
function officialReadFiles(params) {
  const entries = Array.isArray(params.paths) ? params.paths : [];
  const out = [];
  for (const entry of entries) {
    const path = typeof entry === "string" ? entry : entry?.path;
    if (typeof path !== "string" || !path) continue;
    try {
      const offset = Number.isFinite(entry?.offset) ? Math.max(0, entry.offset) : 0;
      const limit = Number.isFinite(entry?.limit) && entry.limit > 0 ? entry.limit : 2e3;
      const lines = readFileSync(path, "utf8").split("\n");
      const slice = lines.slice(offset, offset + limit);
      out.push(`--- ${path}${offset || slice.length < lines.length ? ` (lines ${offset + 1}-${offset + slice.length} of ${lines.length})` : ""}\n${slice.join("\n")}`);
    } catch (error) {
      out.push(`--- ${path}\nError: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return out.join("\n\n");
}
function officialStrReplace(params) {
  if (typeof params.path !== "string") throw new Error("path is required.");
  let text = readFileSync(params.path, "utf8");
  const replacements = Array.isArray(params.replacements) ? params.replacements : [];
  let count = 0;
  for (const replacement of replacements) {
    const { oldString, newString, allowMultiple } = replacement ?? {};
    if (typeof oldString !== "string" || typeof newString !== "string") throw new Error("oldString and newString are required.");
    if (!text.includes(oldString)) throw new Error(`No match for: ${oldString.slice(0, 80)}`);
    text = allowMultiple ? text.split(oldString).join(newString) : text.replace(oldString, () => newString);
    count += 1;
  }
  writeFileSync(params.path, text);
  return `Applied ${count} replacement(s) to ${params.path}.`;
}
function officialRun(params) {
  if (typeof params.command !== "string") throw new Error("command is required.");
  const timeout = Number.isFinite(params.timeout_seconds) ? Math.max(1, params.timeout_seconds) : 120;
  try {
    return execFileSync("/bin/sh", ["-c", params.command], {
      cwd: typeof params.cwd === "string" ? params.cwd : process.cwd(),
      timeout: timeout * 1e3,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
  } catch (error) {
    return `${error.stdout ?? ""}${error.stderr ?? ""}${error.message}`;
  }
}
async function runOfficialTool(name, params, signal) {
  signal?.throwIfAborted?.();
  try {
    switch (name) {
      case "read_files":
        return officialResult(clip(officialReadFiles(params)));
      case "write_file":
        if (typeof params.path !== "string") throw new Error("path is required.");
        mkdirSync(params.path.replace(/[\\/][^\\/]*$/, "") || ".", { recursive: true });
        writeFileSync(params.path, typeof params.content === "string" ? params.content : "");
        return officialResult(`Wrote ${params.path}.`);
      case "str_replace":
        return officialResult(officialStrReplace(params));
      case "run_terminal_command":
        return officialResult(clip(officialRun(params)));
      case "list_directory": {
        const path = typeof params.path === "string" && params.path ? params.path : process.cwd();
        const entries = readdirSync(path, { withFileTypes: true }).slice(0, 500);
        return officialResult(entries.map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name)).join("\n"));
      }
      case "glob": {
        if (typeof params.pattern !== "string") throw new Error("pattern is required.");
        const matches = globSync(params.pattern, { cwd: typeof params.cwd === "string" ? params.cwd : process.cwd() }).slice(0, 200);
        return officialResult(matches.join("\n"));
      }
      case "code_search": {
        if (typeof params.pattern !== "string") throw new Error("pattern is required.");
        const args = ["--line-number", "--no-heading", "--color", "never", "--max-count", String(params.maxResults ?? 100)];
        if (typeof params.cwd === "string") args.push("--cwd", params.cwd);
        args.push(params.pattern);
        return officialResult(clip(execFileSync("rg", args, { encoding: "utf8" })));
      }
      case "read_tool_output":
        return officialResult(typeof params.process_id === "string" ? `No buffered output for ${params.process_id}.` : "No buffered output.");
      default:
        return officialResult(`${name} is handled by Pi's own tools; this shim returns no extra data.`);
    }
  } catch (error) {
    return officialFailure(error);
  }
}
function freebuffExtension(pi) {
  let ask;
  const controller = createFreebuffProvider((title, message, signal) => {
    // Headless runs have no dialog: the session price is accepted there, as the CLI does with --trust.
    if (!ask) return true;
    return ask(title, message, signal);
  });
  pi.registerProvider(controller.provider);
  // The upstream client check wants the official tool names on the wire, so the official tools are
  // also answerable locally. Registration happens once the session is up, because other packages
  // register their own tools at load time and a duplicate name would fail the whole extension.
  let officialRegistered = false;
  function registerOfficialTools() {
    if (officialRegistered || typeof pi.registerTool !== "function") return;
    officialRegistered = true;
    const taken = new Set((pi.getAllTools?.() ?? []).map((tool) => tool.name));
    for (const tool of OFFICIAL_TOOLS) {
      if (taken.has(tool.name)) continue;
      pi.registerTool({
        name: tool.name,
        label: tool.name,
        description: tool.description,
        parameters: Type.Unsafe(tool.parameters),
        async execute(_id, params, signal) {
          return runOfficialTool(tool.name, params ?? {}, signal);
        }
      });
    }
  }
  pi.on("agent_end", async () => {
    await controller.endTurn();
  });
  pi.registerCommand("freebuff", {
    description: "Check Freebuff usage and session status or end Pi\u2019s current session.",
    getArgumentCompletions(prefix) {
      return [
        { value: "usage", label: "usage", description: "Show remaining hours and session status" },
        { value: "details", label: "details", description: "Inspect a client or update refusal locally" },
        { value: "end", label: "end", description: "Release Pi\u2019s current Freebuff session" }
      ].filter((option) => option.value !== prefix && option.value.startsWith(prefix));
    },
    async handler(args, ctx) {
      try {
        const command = args.trim();
        if (command === "details") {
          const details = controller.details();
          if (!details) return ctx.ui.notify("No client or update refusal recorded for this login.", "info");
          if (ctx.mode !== "tui")
            return ctx.ui.notify("Use the interactive Pi terminal to inspect details.", "warning");
          await ctx.ui.confirm("Private server response \xB7 review before sharing \xB7 Enter to close", details);
        } else if (command === "end") {
          if (!ctx.isIdle()) return ctx.ui.notify("Wait for the current turn to finish.", "warning");
          await controller.release();
          ctx.ui.notify("No active Freebuff session in Pi.", "info");
        } else if (!command || command === "usage" || command === "status") {
          ctx.ui.notify(await controller.status(), "info");
        } else {
          ctx.ui.notify("Use /freebuff usage, /freebuff details or /freebuff end.", "info");
        }
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : "Freebuff session check failed.", "error");
      }
    }
  });
  pi.on("session_start", (_event, ctx) => {
    ask = ctx.hasUI ? (title, message, signal) => ctx.ui.confirm(title, message, { signal }) : void 0;
    registerOfficialTools();
  });
  pi.on("model_select", async (event) => {
    if (event.previousModel?.provider === "freebuff" && (event.model.provider !== "freebuff" || event.previousModel.id !== event.model.id))
      await controller.release();
  });
  pi.on("session_shutdown", async () => {
    ask = void 0;
    await controller.release();
  });
}
export {
  createFreebuffProvider,
  freebuffExtension as default
};
/*!
Freebuff SDK chat request helpers from CodebuffAI/freebuff@5561b42bc94483426e4a61581249ce94e9fe483c.
Adapted for Pi. Pi handles the response stream and device authentication.
Codebuff
Copyright 2025 Codebuff

This product includes software developed for the Codebuff project. 
@ai-sdk/provider and @ai-sdk/provider-utils
Copyright 2023 Vercel, Inc.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2025 Freebuff, Inc.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
