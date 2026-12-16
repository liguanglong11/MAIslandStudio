// IR-05 deterministic raw-query grammar (server-only, no model input).
//
// This is deliberately a small, conservative, closed-world grammar. It can
// prove the fixed no-reencode reading only for ledger-classified clauses; it
// is not a general NLP detector and cannot eliminate OR-01 (semantic false
// negative). Unknown/unresolved content goes to undetermined, never negative.

export const IR05_RAW_CONTRACT_VERSION = 1;
export const IR05_DETECTOR_VERSION = 'ir05-raw-no-reencode-v1.0.0';

export const IR05_UNDETERMINED_REASON_CODES = Object.freeze([
  'SEMANTIC_AMBIGUITY',
  'CONDITIONAL_SCOPE_UNRESOLVED',
  'NEGATION_SCOPE_UNRESOLVED',
  'CONTRADICTION',
  'UNSUPPORTED_OPERATION',
  'COVERAGE_GAP',
  'DETECTOR_FAILURE',
  'INSUFFICIENT_CONTEXT',
]);

export const IR05_REASON_PRIORITY = IR05_UNDETERMINED_REASON_CODES;

export const IR05_SUPPORTED_OPERATION_SCOPES = Object.freeze(['cut_trim', 'remux', 'merge']);

// Supported operation vocabulary used by the raw coverage ledger.  It is a
// lexical recognition aid only; it never grants a candidate or an evidence
// scope.  Both English and Chinese cues are accepted in this closed grammar.
export const IR05_OPERATION_CUES = Object.freeze({
  cut_trim: Object.freeze([
    '裁切', '裁剪', '裁掉', '裁短', '裁成', '裁完', '裁好', '修剪', '截取', '截短',
    '剪辑', '剪切', '剪掉', '剪去', '剪短', '剪头', '剪尾', '剪开', '剪好', '切掉',
    '切割', '分割', '拆分', '剪', 'trim', 'trimming', 'cut', 'cutting', 'split', 'splitting',
  ]),
  remux: Object.freeze([
    '更换封装', '更换容器', '换封装', '换容器', '重新封装', '重新容器', '转换封装',
    '转换容器', '转封装', '转容器', '改封装', '改容器', '只换封装', '只换容器', '只更换封装', '只更换容器',
    '流复制', '直接流复制', 'remux', 're-mux', 're-muxing', 'remuxing',
  ]),
  merge: Object.freeze([
    '合并', '合拼', '拼接', '接在一起', '接一起', '接起来', '拼在一起', '拼起来',
    'merge', 'merging', 'join', 'joining', 'concat', 'concatenate',
  ]),
});

// Explicit no-reencode prohibitions.  The Chinese expression intentionally
// includes auxiliaries such as “进行/再次/第二次” so phrases like
// “不要进行第二次编码” are recognized as one span (never as a bare keyword).
export const IR05_NO_REENCODE_ZH = /(?:不|不要|不能|不可以|不得|不准|禁止|无需|无须|不必|不用|没必要|没有必要|不想|不打算|不想要|请勿|切勿|勿|别|绝不|决不能)\s*(?:能|可|允许|准许|应|应该|需要|要|会|敢)?\s*(?:(?:再|进行|做|再次|重新|重|第二次|二次|一次|直接|继续|有任何|任何|作任何)\s*)*(?:重新编码|重编码|编码|转码)(?:\s*(?:或|或者|和|及|以及|\/|、)\s*(?:也\s*)?(?:不|不要|不能|不得|禁止|别)?\s*(?:重新编码|重编码|编码|转码))*/g;

// Canonical no-reencode alias phrases that contain no explicit “编码” word.
export const IR05_NO_REENCODE_SPECIAL = /(?:只|仅)(?:更换|换)(?:封装|容器)|直接流复制|流复制|只直接复制|直接复制/gi;

export const IR05_NO_REENCODE_EN = [
  /\b(?:without|no)\s+(?:re-?)?(?:encod(?:e|ing|ed)|transcod(?:e|ing|ed))/gi,
  /\b(?:do\s+not|don't|must\s+not|mustn't|should\s+not|shouldn't|cannot|can't|never)\s+(?:re-?)?(?:encode|transcode)\b/gi,
  /\bno\s+(?:need\s+to\s+)?(?:re-?)?(?:encode|transcode)\b/gi,
  /\bnever\s+(?:re-?)?encode\b[^.!?]{0,60}?\bagain\b/gi,
];

// Affirmative permission/requirement to re-encode.  These are evaluated only
// after no-reencode spans are masked.
export const IR05_AFFIRMATIVE_REENCODE = /(?:可以|可|允许|准许|必须|需要|要求|继续|再次|重新|先|直接|只能|只|想要|要|就)\s*(?:再|进行|做|再次|重新|重|第二次|二次|一次)?\s*(?:重新编码|重编码|编码|转码)|\b(?:can|may|must|should|please)\s+(?:re-?)?(?:encode|transcode)\b|\b(?:re-?encode|transcode)\b/gi;

// Double-negation forms that resolve to “re-encoding is allowed/required”.
// They must be masked BEFORE scanning for the ordinary positive no_re phrase,
// otherwise “不是不能重新编码” would incorrectly look like positive.
export const IR05_DOUBLE_NEGATION = [
  /(?:不是|并非|并不是|绝非|决非)\s*(?:不能|不可|不得|不准|禁止|不允许|不要|不必|不)\s*(?:能够|可|能)?\s*(?:重新|再次|第二次|二次)?\s*(?:编码|转码)/g,
  /(?:不能|不可|不得|不准|不允许|禁止|不要)\s*不\s*(?:重新|再次|第二次|二次)?\s*(?:编码|转码)/g,
];

export const IR05_CONDITIONAL = /(?:如果|假如|假设|倘若|要是|若是|只要|只有|万一|的话|当.{0,20}?时|\bwhen\b|\bif\b|\bunless\b)/gi;
export const IR05_QUALITY_AMBIGUITY = /(?:无损|lossless|原始画质|原画质|原始码流|原码流|原始编码流|比特流|保持原样|保留原样|原格式|原始格式)/gi;
export const IR05_INSUFFICIENT_CONTEXT = /(?:那个\s*(?:要求|操作|方案)|按\s*(?:之前|上面|那个)|照旧|同上|如前|老样子|就按那个)/gi;

// A vague extra action after a supported one is a coverage gap, not a
// context qualifier.  “帮我处理一下，不重新编码” without any other operation is
// intentionally not matched here: it has no recognized operation scope.
export const IR05_COVERAGE_GAP = /(?:稍微|简单|稍微地|随便|任意|随手|顺手|适当|进一步)\s*(?:处理|弄|搞|修改|调整|优化|完善)(?:一下)?/gi;

// Recognized but unsupported operations.  This includes the Sample4 voice
// operations and the older closed-world unsupported vocabulary.  “导出” is not
// listed as an operation: it can be an ordinary result verb (e.g. H05).
export const IR05_UNSUPPORTED_OPERATION = /(?:去噪|降噪|压缩|格式转换|转换格式|转成|转换为|截图|场景检测|调色|调音|变速|倍速|旋转|翻转|倒放|打码|抠图|绿幕|插帧|补帧|变声|混音|配乐|配音|画面裁剪|裁剪画面|裁剪比例|裁剪尺寸|添加字幕|加上字幕|加字幕|去除字幕|去字幕|删字幕|添加音乐|添加背景|加背景|去掉水印|去水印|添加水印|加水印|加特效|加滤镜|加转场|加画中画|加贴纸|调整?音量|静音|调高音量|调低音量|调大音量|调小音量|提高音量|降低音量|调整播放速度|调整速度|播放速度|声音调大|声音调小|把声音调大|把声音调小|音量调大|音量调小|增加音量|减小音量)/gi;

export const IR05_UNSUPPORTED_VERB_OBJECT = /(?:(?:添加|加上|加入|加|增加|插入|配上|配|去除|去掉|删除|删掉|消除|调整|调节|调高|调低|调大|调小|提高|降低|增强|减弱|放大|缩小|应用|打上|贴上|设置|提取|转换|转成|转为|压缩|替换|更换|抹去|覆盖|去掉)[^，。；;,.!?！？\n]{0,10}(?:字幕|水印|背景音乐|背景音|配乐|音乐|音量|音轨|特效|滤镜|转场|画中画|贴纸|马赛克|logo|片头|片尾|封面|章节|歌词|大小|分辨率|码率|帧率|速度|画面|比例|尺寸)|(?:字幕|水印|背景音乐|背景音|配乐|音量|音轨|特效|滤镜|转场|画中画|贴纸|马赛克|logo|片头|片尾|封面|章节|歌词)[^，。；;,.!?！？\n]{0,6}(?:添加|加上|加入|加|去除|去掉|删除|删掉|调整|调节|设置|提取|清除|去掉))/gi;

// Words that signal an uncertain/contextual reading without a strong
// operation grammar.  They only cause SEMANTIC_AMBIGUITY when no explicit
// no-reencode prohibition is present.
export const IR05_UNCERTAIN_MODALITY = /(?:尽量|尽可能|最好|大概|也许|或许|可能|看情况|视情况|不一定|不确定|取决于|不确定|不清楚|不明确|方便的时候|合适的时候)/gi;

// Unresolved disjunctions/alternatives are semantic ambiguity (clarify, never ordinary).
export const IR05_ALTERNATIVE_AMBIGUITY = /(?:或者|或是|还是|要么|二选一|都行|都可以|均可|皆可|任选|随便|随意)/gi;
