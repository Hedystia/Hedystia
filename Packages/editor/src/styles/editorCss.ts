export const editorCss = `
.he-editor{position:relative;overflow:hidden;background:var(--he-bg);color:var(--he-fg);font-family:var(--he-font-family);font-size:var(--he-font-size);line-height:var(--he-line-height);cursor:text;user-select:none;outline:none}
.he-editor *{box-sizing:border-box}
.he-editor.he-readonly{cursor:default}
.he-editor.he-focused .he-cursor{animation:he-blink 1s steps(2,start) infinite}
.he-scroll{position:absolute;inset:0;overflow:auto;scrollbar-color:var(--he-scrollbar) transparent;scrollbar-width:thin}
.he-scroll::-webkit-scrollbar{width:10px;height:10px}
.he-scroll::-webkit-scrollbar-thumb{background:var(--he-scrollbar);border:2px solid transparent;background-clip:content-box;border-radius:6px}
.he-scroll::-webkit-scrollbar-track{background:transparent}
.he-lines{position:relative;min-width:max-content;min-height:100%;padding-top:var(--he-padding-top);padding-bottom:var(--he-padding-bottom);padding-right:var(--he-minimap-width)}
.he-line{display:flex;height:var(--he-line-height);min-height:var(--he-line-height);position:relative;white-space:pre}
.he-gutter{position:sticky;left:0;z-index:4;display:flex;align-items:center;justify-content:flex-end;gap:8px;width:var(--he-gutter-width);min-width:var(--he-gutter-width);padding:0 12px 0 8px;text-align:right;color:var(--he-line-number);background:var(--he-bg);font-variant-numeric:tabular-nums;font-size:var(--he-font-size);user-select:none;cursor:default}
.he-line.he-active .he-gutter{color:var(--he-active-line-number)}
.he-line.he-folded .he-fold-glyph{transform:rotate(-90deg)}
.he-fold-glyph{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:2px;color:var(--he-fg-muted);opacity:.75;transition:transform .1s ease;cursor:pointer}
.he-fold-glyph:hover{background:var(--he-toolbar-hover);opacity:1}
.he-glyph{width:14px;min-width:14px;text-align:center;font-size:11px}
.he-line-content{position:relative;flex:1;min-width:1px;padding-left:6px;white-space:pre;min-height:var(--he-line-height)}
.he-line-content::before{content:"";position:absolute;inset:0;pointer-events:none;background:transparent}
.he-line.he-active .he-line-content::before{background:var(--he-current-line)}
.he-current-line-highlight{position:absolute;inset:0;background:var(--he-current-line);pointer-events:none;z-index:-1}
.he-token{white-space:pre}
.he-token.tok-comment{color:var(--he-comment);font-style:italic}
.he-token.tok-keyword{color:var(--he-keyword)}
.he-token.tok-string{color:var(--he-string)}
.he-token.tok-number{color:var(--he-number)}
.he-token.tok-type{color:var(--he-type)}
.he-token.tok-function{color:var(--he-function)}
.he-token.tok-variable{color:var(--he-variable)}
.he-token.tok-attribute{color:var(--he-attribute)}
.he-token.tok-tag{color:var(--he-tag)}
.he-token.tok-metatag{color:var(--he-metatag)}
.he-token.tok-operator{color:var(--he-operator)}
.he-token.tok-regex{color:var(--he-regex)}
.he-token.tok-error{color:var(--he-error)}
.he-selected{background:var(--he-selection);border-radius:2px}
.he-find-match{background:var(--he-find-match);outline:1px solid var(--he-find-match-border)}
.he-find-match-current{background:var(--he-find-match-current);outline:1px solid var(--he-find-match-current-border)}
.he-word-highlight{background:var(--he-word-highlight);border-radius:2px}
.he-current-word{box-shadow:0 0 0 1px var(--he-fg-muted);border-radius:2px}
.he-decoration{text-decoration:underline wavy var(--he-error);text-underline-offset:3px}
.he-whitespace{color:var(--he-whitespace)}
.he-cursor{position:absolute;width:2px;height:var(--he-line-height);background:var(--he-cursor);pointer-events:none;z-index:8;left:0;top:0}
.he-cursor.he-cursor-secondary{background:var(--he-cursor-secondary);opacity:.85}
.he-selection-box{position:absolute;background:var(--he-selection);pointer-events:none;z-index:2}
.he-input{position:absolute;left:0;top:0;width:1px;height:1px;padding:0;border:0;margin:0;opacity:0;color:transparent;background:transparent;caret-color:transparent;resize:none;overflow:hidden;outline:none;pointer-events:none;z-index:-1}
.he-minimap{position:absolute;top:0;right:0;bottom:0;width:var(--he-minimap-width);background:var(--he-minimap-bg);border-left:1px solid var(--he-border);z-index:6;pointer-events:none;overflow:hidden}
.he-minimap canvas{display:block;width:100%;height:100%}
.he-minimap-slider{position:absolute;left:0;right:0;background:var(--he-minimap-slider);pointer-events:none}
.he-overview-ruler{position:absolute;top:0;bottom:0;right:var(--he-minimap-width);width:6px;background:var(--he-overview-bg);z-index:5;pointer-events:none}
.he-overview-marker{position:absolute;left:0;right:0;height:2px}
.he-scroll-shadow{position:absolute;left:0;right:0;height:5px;pointer-events:none;z-index:7}
.he-widget{position:absolute;z-index:30;background:var(--he-widget-bg);color:var(--he-fg);border:1px solid var(--he-widget-border);border-radius:4px;box-shadow:var(--he-widget-shadow);font-family:var(--he-font-family);font-size:var(--he-font-size);user-select:text}
.he-find-widget{top:6px;right:calc(var(--he-minimap-width) + 18px);padding:6px;display:flex;flex-direction:column;gap:5px;width:340px;max-width:calc(100% - 80px)}
.he-find-row{display:flex;align-items:center;gap:4px}
.he-find-widget input{flex:1;min-width:0;height:26px;border:1px solid var(--he-input-border);border-radius:3px;background:var(--he-input-bg);color:var(--he-fg);padding:0 7px;font:inherit;outline:none}
.he-find-widget input:focus{border-color:var(--he-focus-border)}
.he-find-widget button{height:24px;min-width:24px;border:1px solid transparent;border-radius:3px;background:transparent;color:var(--he-fg);font:inherit;cursor:pointer;padding:0 5px}
.he-find-widget button:hover{background:var(--he-toolbar-hover)}
.he-find-count{color:var(--he-fg-muted);font-size:12px;min-width:44px;text-align:center;white-space:nowrap}
.he-find-option.active{background:var(--he-toolbar-active);border-color:var(--he-focus-border)}
.he-suggest-widget{min-width:240px;max-width:420px;max-height:220px;overflow:auto;padding:4px 0}
.he-suggest-item{display:flex;align-items:center;gap:8px;padding:3px 10px;cursor:pointer;white-space:nowrap}
.he-suggest-item.he-selected,.he-suggest-item:hover{background:var(--he-list-active);color:var(--he-list-active-fg)}
.he-suggest-kind{display:inline-flex;width:16px;justify-content:center;color:var(--he-symbol-icon);font-size:11px}
.he-suggest-detail{margin-left:auto;color:var(--he-fg-muted);font-size:12px;overflow:hidden;text-overflow:ellipsis}
.he-hover-widget{padding:6px 9px;max-width:520px;white-space:pre-wrap;line-height:1.45}
.he-context-menu{min-width:180px;padding:4px 0}
.he-context-item{padding:5px 12px;cursor:pointer;display:flex;justify-content:space-between;gap:20px}
.he-context-item:hover{background:var(--he-list-active);color:var(--he-list-active-fg)}
.he-context-separator{height:1px;background:var(--he-border);margin:4px 0}
.he-diff-editor{display:flex;gap:2px;width:100%;height:100%;background:var(--he-bg);overflow:hidden}
.he-diff-editor.he-diff-inline{display:block}
.he-diff-pane{position:relative;flex:1;min-width:0;height:100%}
.he-diff-pane .he-editor{width:100%;height:100%}
.he-diff-insert,.he-diff-inserted-line{background:var(--he-diff-insert)}
.he-diff-delete,.he-diff-deleted-line{background:var(--he-diff-delete)}
.he-diff-inserted-glyph{background:var(--he-diff-insert)}
.he-diff-deleted-glyph{background:var(--he-diff-delete)}
.he-line.he-diff-insert-line .he-line-content::before{background:var(--he-diff-insert)}
.he-line.he-diff-delete-line .he-line-content::before{background:var(--he-diff-delete)}
.he-view-zone{position:relative;background:var(--he-widget-bg);border-top:1px solid var(--he-border);border-bottom:1px solid var(--he-border);white-space:pre-wrap;padding:4px 8px;font-size:12px;line-height:1.4}
.he-status-widget{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:flex-end;padding:2px 6px;pointer-events:none;z-index:25}
@keyframes he-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
`;
