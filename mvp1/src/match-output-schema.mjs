// Strict JSON Schema for the qwen4-max Chat Completions structured-output path.
// This is the provider-side structural constraint only; validateModelShape and
// the evidence/tool grounding checks remain the server-side source of truth.
import { OPERATION_SCOPES } from './constraint-definitions.mjs';
import { OPERATION_INTENT_SUPPORTED_SCOPES } from '../../mvp2/src/operation-intent.mjs';

const STRING_ARRAY_SCHEMA = {
  type: 'array',
  items: { type: 'string', minLength: 1, maxLength: 160 },
  maxItems: 10,
};

export const MATCH_OUTPUT_SCHEMA_NAME = 'maisland_match_output';

// Phase 2: model-authored OperationIntent IR v1.  The provider-side schema can
// express the closed object/array shapes, enums, required fields and cardinality
// limits.  It cannot check that offsets index the original query, that quote is
// the exact slice, that endpoints are grapheme boundaries, that mentions do not
// overlap, that coverage is complete, that membership roles agree, or that one
// mention belongs to at most one relation.  The deterministic validator owns
// those rules; this schema must never be advertised as checking them.
const MENTION_ID_VALUES = Array.from({ length: 32 }, (_, index) => `m${index + 1}`);
const RELATION_ID_VALUES = Array.from({ length: 16 }, (_, index) => `r${index + 1}`);
const IR_SCOPE_VALUES = [...OPERATION_INTENT_SUPPORTED_SCOPES, null];

export const OPERATION_INTENT_IR_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['version', 'mentions', 'relations'],
  properties: {
    version: { type: 'integer', const: 1 },
    mentions: {
      type: 'array',
      minItems: 1,
      maxItems: 32,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'start', 'end', 'quote', 'role', 'scope'],
        properties: {
          id: { type: 'string', enum: MENTION_ID_VALUES },
          start: { type: 'integer' },
          end: { type: 'integer' },
          // 1500 is not an invented quote bound: validateNeed enforces the
          // accepted request length after trim (matcher.mjs:15) and the form
          // has maxlength 1500 (views.mjs:16). A quote is a slice of that q.
          quote: { type: 'string', minLength: 1, maxLength: 1500 },
          role: {
            type: 'string',
            enum: ['required', 'excluded', 'alternative', 'unsupported', 'context', 'uncertain'],
          },
          scope: { type: ['string', 'null'], enum: IR_SCOPE_VALUES },
        },
      },
    },
    relations: {
      type: 'array',
      maxItems: 16,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'kind', 'members'],
        properties: {
          id: { type: 'string', enum: RELATION_ID_VALUES },
          kind: { type: 'string', enum: ['all_of', 'sequence', 'alternative', 'conditional', 'unresolved'] },
          members: {
            type: 'array',
            minItems: 1,
            maxItems: 32,
            items: { type: 'string', enum: MENTION_ID_VALUES },
          },
        },
        allOf: [
          {
            if: {
              properties: { kind: { enum: ['all_of', 'sequence'] } },
              required: ['kind'],
            },
            then: { properties: { members: { minItems: 2 } } },
          },
        ],
      },
    },
  },
};

export const MATCH_OUTPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['requirement', 'candidates', 'insufficient_reason'],
  properties: {
    requirement: {
      type: 'object',
      additionalProperties: false,
      required: [
        'task', 'desired_outcome', 'scenario', 'hard_constraints',
        'soft_preferences', 'missing_information', 'clarity', 'clarifying_question',
      ],
      properties: {
        task: { type: 'string' },
        desired_outcome: { type: 'string' },
        scenario: { type: 'string' },
        hard_constraints: STRING_ARRAY_SCHEMA,
        // R2-C-01A source of truth. The legacy scalar below is accepted
        // only as a one-element compatibility spelling (validated in shape).
        operation_scopes: {
          type: 'array',
          minItems: 1,
          maxItems: OPERATION_SCOPES.length,
          items: { type: 'string', enum: [...OPERATION_SCOPES] },
        },
        operation_scope: { type: 'string', enum: [...OPERATION_SCOPES] },
        // Phase 2 model IR.  Optional here because the frozen applicability is
        // a server-side gate decision, not a provider schema condition.  The
        // Output Validator checks the candidate when present and requires it
        // only when its caller explicitly marks the operation-intent contract
        // applicable.
        operation_intent: OPERATION_INTENT_IR_JSON_SCHEMA,
        soft_preferences: STRING_ARRAY_SCHEMA,
        missing_information: STRING_ARRAY_SCHEMA,
        clarity: { type: 'string', enum: ['clear', 'needs_clarification', 'insufficient_info'] },
        clarifying_question: { type: 'string' },
      },
    },
    candidates: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['tool_id', 'fit_level', 'evidence_ids', 'uncertainty'],
        properties: {
          tool_id: { type: 'string', minLength: 1 },
          fit_level: { type: 'string', enum: ['strong', 'possible', 'weak'] },
          evidence_ids: {
            type: 'array',
            items: { type: 'string', minLength: 1 },
            minItems: 1,
            maxItems: 4,
          },
          uncertainty: { type: 'string' },
        },
      },
    },
    insufficient_reason: { type: ['string', 'null'] },
  },
  allOf: [
    {
      if: {
        properties: {
          requirement: {
            properties: { clarity: { const: 'clear' } },
            required: ['clarity'],
          },
        },
        required: ['requirement'],
      },
      then: { properties: { requirement: { properties: { task: { minLength: 1 } } } } },
    },
    {
      if: {
        properties: {
          requirement: {
            properties: { clarity: { const: 'needs_clarification' } },
            required: ['clarity'],
          },
        },
        required: ['requirement'],
      },
      then: { properties: { requirement: { properties: { clarifying_question: { minLength: 1 } } } } },
    },
    {
      if: {
        properties: {
          requirement: {
            properties: { clarity: { enum: ['needs_clarification', 'insufficient_info'] } },
            required: ['clarity'],
          },
        },
        required: ['requirement'],
      },
      then: { properties: { candidates: { maxItems: 0 } } },
    },
  ],
};

export function buildMatchResponseFormat() {
  return {
    type: 'json_schema',
    json_schema: {
      name: MATCH_OUTPUT_SCHEMA_NAME,
      strict: true,
      schema: MATCH_OUTPUT_JSON_SCHEMA,
    },
  };
}
