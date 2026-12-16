// Single source of truth for the canonical hard-constraint vocabulary.
//
// The model chooses only the canonical tokens below. Aliases are language-level
// normalization inputs for that choice and for server-side recognition of an
// already-declared hard constraint; they are not extra vocabulary tokens.
//
// The original 13 specs keep their legacy evidence-term checker. The four I-03
// specs use curated evidence-ID anchors only: a keyword by itself never proves
// that a tool satisfies the constraint. Anchors require verification_status
// === 'verified' and the evidence row's tool_id to match the anchored tool.
const legacy = (key, canonical, aliases, evidence) => ({ key, canonical, aliases, evidence });
const anchored = (key, canonical, aliases, evidenceIds, scope, promptRule) => ({ key, canonical, aliases, evidenceIds, scope, promptRule });

// R2-C-01A: the only operation-scope values accepted by requirement.operation_scopes.
// The current consumer is the anchored "不重新编码" constraint; other constraints
// do not read this field. "unknown" and "other" are explicit fail-closed values:
// no current anchor is approved for either of them.
export const OPERATION_SCOPES = Object.freeze(['cut_trim', 'remux', 'merge', 'other', 'unknown']);

export const CONSTRAINT_DEFINITIONS = Object.freeze([
  legacy('free', '免费', ['免费', 'free'], ['免费', 'free']),
  legacy('open_source', '开源', ['开源', 'open source', 'open-source'], ['开源', 'open source', 'open-source']),
  legacy('cross_platform', '跨平台', ['跨平台', 'cross-platform'], ['跨平台', 'cross-platform']),
  legacy('macos', 'macOS', ['macos', 'mac os', 'mac'], ['macos', 'mac os x']),
  legacy('windows', 'Windows', ['windows'], ['windows']),
  legacy('linux', 'Linux', ['linux'], ['linux']),
  legacy('android', 'Android', ['android'], ['android']),
  legacy('ios', 'iOS', ['ios'], ['ios']),
  legacy('notebook', 'Notebook', ['notebook'], ['notebook']),
  legacy('python', 'Python', ['python'], ['python']),
  legacy('sql', 'SQL', ['sql'], ['sql']),
  legacy('browser', '浏览器', ['浏览器', 'browser'], ['浏览器', 'browser', 'web-based', 'web based']),
  legacy('local', '本地', ['本地', 'local'], ['本地', 'local']),
  anchored(
    'no_account',
    '无需账号',
    ['无需账号', '无需账户', '无需注册', '不用注册', '不想注册账号', '不想注册', '不想创建账号', '不用登录', '无需登录', '不想登录', '不必登录', '不必注册', '免登录', '免注册', '无账号', 'no account', 'no login', 'no sign-up', 'no registration'],
    [{ evidenceId: 'cev-682daae8-6', toolId: 'localsend' }],
    'User explicitly requires that using the tool needs no account, registration, or login. It does not mean anonymous network protocols or that no proof of ownership is needed for a transfer.',
    'use when the user explicitly requires no account/registration/login to use the tool (e.g. 必须无需注册、不用登录); a passing mention of accounts or an optional signup is not enough.'
  ),
  anchored(
    'no_reencode',
    '不重新编码',
    ['不重新编码', '不能重新编码', '不要重新编码', '无需重新编码', '不可重新编码', '禁止重新编码', '不转码', '不能转码', '不要转码', '无需转码', '禁止转码', '不重编码', '直接流复制', '流复制', '只换封装', '只换容器', 'without re-encoding', 'no re-encoding', 'no transcode'],
    [
      { evidenceId: 'cev-cb072760-2', toolId: 'losslesscut', appliesTo: ['remux'] },
      { evidenceId: 'cev-cb072760-6', toolId: 'losslesscut', appliesTo: ['cut_trim'] },
      { evidenceId: 'cev-cb072760-7', toolId: 'losslesscut', appliesTo: ['merge'] }
    ],
    'User explicitly requires no re-encode/transcode for the operation(s) they asked for. It is not a synonym for 无损/lossless: a lossless codec can still re-encode. Do not add this token for a 无损 request unless no re-encoding is actually required. Every operation in requirement.operation_scopes needs applicable evidence: remux evidence does not prove cutting/trimming, and cut evidence does not prove remux. If any operation is unknown, do not default to remux or cut_trim.',
    'use only when the user explicitly prohibits re-encoding/transcoding for their requested operation(s) (e.g. 不能重新编码、不要转码). Do not map 无损/lossless to this token; that is a different constraint. When this token is hard, you MUST also set requirement.operation_scopes to a non-empty array of unique values from "cut_trim" (cut/trim/split), "remux" (change container without editing content), "merge" (concatenate), "other" (another explicit no-reencode operation), and "unknown" (cannot tell). List EVERY operation to which this hard constraint applies; do not list only the main one and omit another. For an explicit compound request (for example cut and merge) list all of them. Determine them only from the user\'s explicit request, never from a tool name or the evidence offered. If the operation is ambiguous or cannot be told, use the single value ["unknown"] and ask for clarification; never guess. Missing, unknown, extra or incomplete scopes cannot satisfy this hard constraint. Omit operation_scopes when 不重新编码 is not a hard constraint.'
  ),
  anchored(
    'open_format',
    '开放格式',
    ['开放格式', '开放文件格式', '非专有格式', '不锁定格式', '开放标准格式', 'open format', 'open file format', 'open formats', 'open file formats'],
    [{ evidenceId: 'ev-obsidian-02', toolId: 'obsidian' }],
    'User explicitly requires an open/non-proprietary file format for the output or stored data. Markdown support, export support, or a generic open-source claim alone is not proof of an open file format.',
    'use only when the user requires an open/non-proprietary file format as a selection condition (e.g. 必须使用开放格式; 想找一款使用开放文件格式的笔记应用). 最好支持开放格式 is a soft preference, not hard. Markdown support/export alone is not proof.'
  ),
  anchored(
    'multi_user_collaboration',
    '多人协作',
    ['多人协作', '多人合作', '团队协作', '同事协作', '一起协作', '支持协作', '共同编辑', '协同编辑', '多人共同编辑', '多人协同', '协作', 'collaboration', 'collaborative editing', 'multi-user collaboration'],
    [{ evidenceId: 'ev-excalidraw-01', toolId: 'excalidraw' }, { evidenceId: 'ev-excalidraw-02', toolId: 'excalidraw' }],
    'User explicitly requires multiple people to collaborate or share editing/work on the same artifact. AI-agent collaboration is not human multi-user collaboration. A generic word 协作 is not enough without an actual requirement; the model must read the context.',
    'use only when the user explicitly requires human multi-user/shared collaboration with a hard cue (e.g. 必须支持多人协作、还要让同事一起协作). A bare ability phrase like 能和团队协作 or 支持协作 describes the task; it is not automatically hard. 希望多人协作 is a soft preference. Do not count AI-agent collaboration (e.g. collaborate with agents).'
  ),
]);

export const CONSTRAINT_VOCABULARY = Object.freeze(CONSTRAINT_DEFINITIONS.map((spec) => spec.canonical));

// Re-export a compact guidance block so the prompt and the checker cannot drift.
export const HARD_CONSTRAINT_GUIDANCE = Object.freeze(
  CONSTRAINT_DEFINITIONS.filter((spec) => spec.promptRule).map((spec) => `- "${spec.canonical}": ${spec.promptRule}`)
);
