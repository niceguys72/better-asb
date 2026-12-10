// Editable starting card format requested for better-asb.
export function applyDefaultCard(options) {
    const format = options.profiles[options.profileCurrent].options.anki.cardFormats[0];
    if (!format || format.deck || format.model || Object.keys(format.fields).length) return false;
    format.deck = 'PC: 語彙収集';
    format.model = 'Basic (optional reversed card)';
    format.fields = vocabularyFields();
    return true;
}

export function vocabularyFields() {
    const templates = {
        Front: '{expression}',
        Back: '{glossary-brief}',
        'Add Reverse': '',
        Sentence: '{cloze-prefix}({cloze-body}){cloze-suffix}',
        'Sentence No word': '{cloze-prefix} ( . . . ) {cloze-suffix}',
        Reading: '{furigana}',
        Kanji: '',
        Audio: '{audio}',
    };
    return Object.fromEntries(
        Object.entries(templates).map(([name, value]) => [name, { value, overwriteMode: 'coalesce' }])
    );
}
