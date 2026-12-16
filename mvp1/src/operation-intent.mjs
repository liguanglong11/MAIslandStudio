// R2-C-01A / R2-C-01A-R1: operation-intent gate derived from the unmodified user query.
//
// This is deliberately NOT an evidence verifier and NOT a general-purpose NLP
// component. It is a small, closed-world coverage guard over the three
// machine-verifiable operation ranges. A clear query can only pass if the
// model declares exactly the set that is visibly requested. Anything outside
// this small grammar is left to the existing needs_clarification path.

import { OPERATION_SCOPES } from './constraint-definitions.mjs';

export const OPERATION_SCOPE_LABELS = Object.freeze({
  cut_trim: '裁切/修剪',
  remux: '更换封装',
  merge: '合并',
  other: '其他操作',
  unknown: '无法确定',
});

// Closed cue table. These words only establish which operation scopes a query
// asks about; they never count as evidence that a tool can perform the operation.
const OPERATION_CUES = Object.freeze({
  cut_trim: Object.freeze([
    '裁切', '裁剪', '裁掉', '剪辑', '剪切', '剪掉', '剪去', '剪短', '剪头', '剪尾',
    '修剪', '截取', '截短', '分割', '拆分', '切割', '切掉', 'trim', 'split', 'cut',
  ]),
  remux: Object.freeze([
    '更换封装', '更换容器', '换封装', '换容器', '重新封装', '重新容器',
    '转换封装', '转换容器', '转封装', '转容器', '改封装', '改容器',
    '只换封装', '只换容器', '直接流复制', '流复制', 'remux', 're-mux',
  ]),
  merge: Object.freeze([
    '合并', '拼接', '合拼', '接在一起', 'concat', 'concatenate', 'merge', 'join',
  ]),
});

// R2-C-01A-R1: coverage and polarity need more than "did a cue word occur?".
// An operation request is complete only when every action mention is one of
// the controlled scopes, each cue has a determinate positive/negative role, and
// unresolved choices are left to the clarification path. These regexes are
// deliberately small support structures, not a general NLP layer.
const UNCOVERED_ACTION_RE =
  /(?:去噪|降噪|压缩|转码|重新编码|重编码|格式转换|转换格式|转成|转换为|导出|截图|场景检测|调色|调音|变速|倍速|旋转|翻转|倒放|打码|抠图|绿幕|插帧|补帧|变声|混音|配乐|配音|画面裁剪|裁剪画面|裁剪比例|裁剪尺寸|添加字幕|加上字幕|加字幕|去除字幕|去字幕|删字幕|添加音乐|添加背景|加背景|去掉水印|去水印|添加水印|加水印|加特效|加滤镜|加转场|加画中画|加贴纸|调整?音量|静音)/i;
const UNCOVERED_VERB_OBJECT_RE =
  /(?:(?:添加|加上|加入|加|增加|插入|配上|配|去除|去掉|删除|删掉|消除|调整|调节|调高|调低|调大|调小|提高|降低|增强|减弱|放大|缩小|应用|打上|贴上|设置|提取|导出|转换|转成|转为|压缩|替换|更换|裁剪|剪掉|裁掉|抹去|覆盖|去掉)[^，。；;,.!?！？\n]{0,10}(?:字幕|水印|背景音乐|背景音|配乐|音乐|音量|音轨|特效|滤镜|转场|画中画|贴纸|马赛克|logo|片头|片尾|封面|章节|歌词|大小|分辨率|码率|帧率|速度|画面|比例|尺寸)|(?:字幕|水印|背景音乐|背景音|配乐|音量|音轨|特效|滤镜|转场|画中画|贴纸|马赛克|logo|片头|片尾|封面|章节|歌词)[^，。；;,.!?！？\n]{0,6}(?:添加|加上|加入|加|去除|去掉|删除|删掉|调整|调节|设置|提取|导出|清除|去掉))/i;
const AMBIGUOUS_EXPRESSION_RE =
  /(?:或者|或是|或|还是|要么|二选一|都行|都可以|均可|皆可|任选|随便|随意|如果|假如|假设|倘若|要是|若是|的话|否则|能否|是否可以|可不可以|要不要|需不需要|可能|也许|或许|大概|视情况|看情况|不确定|无所谓)/i;

// Negation can precede the cue ("不要裁切") or follow it ("裁切不需要").
// The after-pattern is anchored to the start of the rest of the same clause,
// so an unrelated "不" later in a sentence does not negate this operation.
const NEGATION_BEFORE_RE =
  /(?:不需要|不想要|不想|不要|不用|不必|无须|无需|没必要|没有必要|不做|不采用|不考虑|不能|不可|禁止|不准|避免|并非|不是|没有|不再|不打算|不准备|没打算|不会|别|勿|请勿)/;
const NEGATION_AFTER_RE =
  /^[\s，,、]*(?:(?:这|那)(?:件|个|项)?(?:事|操作)?|这个操作|这项|操作|的话|就|也|都|先|可以|完全|其实|暂时|暂|目前|现在|并)*[\s，,、]*(?:不需要|不必要|不用|不必|不要|不要做|无需|无须|没必要|没有必要|不做|不要做|不需要做|不用做|就算了|算了|免了|就免了|不是必须(?:的)?|不是必需(?:的)?|非必须|可省略|可以不做|可以不选|取消|省略|不要求|不强制|可以不|可以不要)/;
const CLAUSE_SPLIT_RE = /[，,。.!?！？;；\n\r]+|(?<!不)(?:但是|可是|然而|不过|而是|而要|但)/;

function normalized(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase();
}

// Remove only negative no-reencode/no-transcode phrases. A leftover positive
// mention of encoding/transcoding is an uncovered/ambiguous action and is
// handled below. Plain "编码参数" (merge query) is not touched.
function removeNoReencodePhrases(text) {
  const prefix = '(?:不(?:需要|想|要|能|可|用|得|必|许)?|没有|无需|无须|禁止|避免|不用|不必|请勿|别|勿)';
  return text
    .replace(new RegExp(`${prefix}\\s*重新?\\s*编码`, 'g'), ' ')
    .replace(new RegExp(`${prefix}\\s*转\\s*码`, 'g'), ' ');
}

function cueOccurrences(text, cue) {
  const found = [];
  if (/^[a-z0-9-]+$/i.test(cue)) {
    const escaped = cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'gi');
    let match;
    while ((match = re.exec(text)) !== null) {
      // The leading boundary may be a consumed character. Locate the actual
      // word start inside the match so prefix/suffix windows stay correct.
      const offset = match[0].toLowerCase().lastIndexOf(cue.toLowerCase());
      found.push({ index: match.index + Math.max(0, offset), length: cue.length });
      if (match.index === re.lastIndex) re.lastIndex += 1;
    }
  } else {
    let from = text.indexOf(cue);
    while (from >= 0) {
      found.push({ index: from, length: cue.length });
      from = text.indexOf(cue, from + cue.length);
    }
  }
  return found;
}

function cueHits(text) {
  const found = new Set();
  const hits = [];
  for (const scope of OPERATION_SCOPES) {
    for (const cue of OPERATION_CUES[scope] || []) {
      for (const occurrence of cueOccurrences(text, cue)) {
        found.add(scope);
        hits.push({ scope, cue, ...occurrence });
      }
    }
  }
  return { scopes: OPERATION_SCOPES.filter((scope) => found.has(scope)), hits };
}

function hasNegationBefore(text) {
  const before = text.trimEnd();
  return NEGATION_BEFORE_RE.test(before) || /(?<!但)不$/.test(before);
}
function hasNegationAfter(text) {
  return NEGATION_AFTER_RE.test(text);
}
function isPureNegationClause(text) {
  // A following punctuation clause may negate the preceding operation only
  // when that whole clause is a negation (“裁切，不需要”).  “裁切，不要降低画质”
  // is a quality requirement, not a negation of the operation.
  let candidate = text.trim().replace(/^(?:我|我们)?(?:觉得|认为|感觉|想)(?:其实|真的|完全|也|都)?\s*/, '');
  if (!candidate) return false;
  const matched = candidate.match(NEGATION_AFTER_RE);
  if (!matched) return false;
  const rest = candidate.slice(matched[0].length).replace(/[\s，,、。.!?！？]/g, '');
  return rest === '' || /^(?:做|的|了|吧|啦|啊|呀|哦|呢|而已|就行|也可以|也行|也罢|就好了)$/.test(rest);
}
function hasUncoveredOperation(text) {
  return UNCOVERED_ACTION_RE.test(text) || UNCOVERED_VERB_OBJECT_RE.test(text);
}

/**
 * Derive the operation set visibly requested by the raw query.
 *
 * Clauses are processed independently so a negation can attach to its own
 * operation ("裁切不需要，只更换封装") without poisoning the next clause.
 * A scope with both positive and negative mentions is ambiguous.
 * @returns {{kind:'known',scopes:string[]}|{kind:'ambiguous',reason:string}}
 */
export function deriveOperationIntent(query) {
  const text = removeNoReencodePhrases(normalized(query));
  const clauses = text.split(CLAUSE_SPLIT_RE).map((part) => part.trim()).filter(Boolean);
  const positive = new Set();
  const negative = new Set();
  let anyCue = false;
  for (let clauseIndex = 0; clauseIndex < clauses.length; clauseIndex++) {
    const clause = clauses[clauseIndex];
    const { hits } = cueHits(clause);
    if (!hits.length) continue;
    anyCue = true;
    const nextClause = clauses[clauseIndex + 1] || '';
    const nextHasCue = cueHits(nextClause).hits.length > 0;
    // Also catch a post-cue negation placed in the next short punctuation
    // clause: “裁切，不需要，只更换封装”.  It must not contain its own cue
    // (then it negates that other cue, not the previous one).
    const negatesPriorClause = !nextHasCue && Boolean(nextClause) && isPureNegationClause(nextClause);
    for (const hit of hits) {
      const before = clause.slice(0, hit.index);
      const after = clause.slice(hit.index + hit.length);
      if (hasNegationBefore(before) || hasNegationAfter(after) ||
          (after.trim() === '' && negatesPriorClause)) negative.add(hit.scope);
      else positive.add(hit.scope);
    }
  }
  if (!anyCue) return { kind: 'ambiguous', reason: 'no_explicit_operation' };
  if (hasUncoveredOperation(text)) return { kind: 'ambiguous', reason: 'uncovered_operation' };
  if (AMBIGUOUS_EXPRESSION_RE.test(text)) return { kind: 'ambiguous', reason: 'ambiguous_expression' };
  if ([...positive].some((scope) => negative.has(scope))) return { kind: 'ambiguous', reason: 'conflicting_polarity' };
  if (!positive.size) return { kind: 'ambiguous', reason: 'no_positive_operation' };
  return { kind: 'known', scopes: OPERATION_SCOPES.filter((scope) => positive.has(scope)) };
}

/** Validate/normalize a server-visible operation_scopes array. */
export function validateOperationScopesValue(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, message: 'operation_scopes 必须为非空数组' };
  }
  if (value.length > OPERATION_SCOPES.length) {
    return { ok: false, message: `operation_scopes 最多 ${OPERATION_SCOPES.length} 项` };
  }
  const trimmed = value.map((scope) => (typeof scope === 'string' ? scope.trim() : scope));
  if (trimmed.some((scope) => typeof scope !== 'string' || !OPERATION_SCOPES.includes(scope))) {
    return { ok: false, message: `operation_scopes 每项必须为 ${OPERATION_SCOPES.join(' / ')} 之一` };
  }
  if (new Set(trimmed).size !== trimmed.length) {
    return { ok: false, message: 'operation_scopes 不允许重复项' };
  }
  if (trimmed.includes('unknown') && trimmed.length > 1) {
    return { ok: false, message: 'unknown 必须单独出现，不能与具体操作混用' };
  }
  return { ok: true, value: OPERATION_SCOPES.filter((scope) => trimmed.includes(scope)) };
}

/** Compare two scope sets; ordering does not matter. */
export function compareOperationScopes(required, declared) {
  const req = Array.isArray(required) ? [...new Set(required)] : [];
  const dec = Array.isArray(declared) ? [...new Set(declared)] : [];
  const missing = req.filter((scope) => !dec.includes(scope));
  const extra = dec.filter((scope) => !req.includes(scope));
  return { ok: missing.length === 0 && extra.length === 0, missing, extra };
}

function labelsFor(scopes) {
  return scopes.map((scope) => OPERATION_SCOPE_LABELS[scope] || scope).join('、');
}

/** Build the (existing) clarity/clarifying_question payload used for questions. */
export function buildOperationClarification(intent, declaredScopes = []) {
  if (intent.kind !== 'known') {
    const reasons = {
      no_explicit_operation: '没有识别到明确的操作范围',
      ambiguous_expression: '操作表达存在歧义',
      negated_operation: '操作表达带否定，无法确定完整范围',
      conflicting_polarity: '同一操作同时出现肯定和否定，无法确定',
      no_positive_operation: '提到的操作都被否定，未找到需要执行的操作',
      uncovered_operation: '存在当前未覆盖的相关操作',
    };
    return `请明确你要执行的操作范围（裁切/修剪、更换封装、合并，可多选）。${reasons[intent.reason] || '无法确定完整操作范围'}，我不会替你猜测。`;
  }
  const cmp = compareOperationScopes(intent.scopes, declaredScopes);
  if (cmp.missing.length || cmp.extra.length) {
    const bits = [];
    if (cmp.missing.length) bits.push(`缺少「${labelsFor(cmp.missing)}」`);
    if (cmp.extra.length) bits.push(`多出「${labelsFor(cmp.extra)}」`);
    return `你原始需求中可见的操作范围是「${labelsFor(intent.scopes)}」，但当前识别结果${bits.join('、')}。请确认你实际需要的全部操作。`;
  }
  return `请确认你要执行的全部操作范围：是否包括「${labelsFor(intent.scopes)}」？`;
}

/**
 * Gate the model-declared set against the operation set derived from raw q.
 * Returns ok:true only when the raw query is determinate and the sets are equal.
 */
export function evaluateOperationIntentGate(query, declaredScopes) {
  const intent = deriveOperationIntent(query);
  if (intent.kind !== 'known') {
    return { ok: false, code: `operation_intent_${intent.reason}`, intent,
      question: buildOperationClarification(intent, declaredScopes) };
  }
  const cmp = compareOperationScopes(intent.scopes, Array.isArray(declaredScopes) ? declaredScopes : []);
  if (!cmp.ok) {
    return { ok: false,
      code: cmp.missing.length ? 'operation_scope_incomplete' : 'operation_scope_extra',
      intent, missing: cmp.missing, extra: cmp.extra,
      question: buildOperationClarification(intent, declaredScopes) };
  }
  return { ok: true, intent };
}
