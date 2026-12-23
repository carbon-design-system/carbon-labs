import{b as p}from"./iframe-BGoPs5UD.js";import{n as d,e as u}from"./ref-B5jys1ZZ.js";import{a as y,M as b,m as w,p as k}from"./story-helpers-BYPLXD1P.js";import"./icon-button-CrujGXXb.js";import"./definition-tooltip-ByPh9Wuf.js";import"./text-input-CAteZmw_.js";import"./search-skeleton-C6KalbQr.js";import{i as h}from"./icon-loader-eiTfnTH6.js";import{_ as x}from"./16-C2f9e6nj.js";import"./preload-helper-PPVm8Dsz.js";import"./async-directive-C8vQrcka.js";import"./directive-jorct-Oe.js";import"./property-Cj1r6fk7.js";import"./settings-D3xmXH_j.js";import"./16-CG9Nr_Yl.js";import"./dropdown-skeleton-BFNbFw-b.js";import"./decorate-CpR45XrY.js";import"./collection-helpers-CZMNkt7h.js";import"./host-listener-DN1-XIwx.js";import"./focus-WUFgLhGE.js";import"./state-BSO-ZOkB.js";import"./query-BYlH-2gt.js";import"./class-map-CxjRk31W.js";import"./if-defined-DThG3Xt6.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-CFWVrbao.js";import"./16-D2D2BmgD.js";import"./button-JEFJ3q2V.js";import"./button-skeleton-D90i055R.js";import"./search-CF4FqJxp.js";import"./if-non-empty-DkFrUqmo.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./operational-tag-Bhn-DSuX.js";import"./16-hRAwM-Pz.js";import"./16-6kc5uvIN.js";import"./16-iEvmxbCa.js";import"./floating-ui.dom-BdWhvGDE.js";import"./index-DD71omwN.js";import"./unsafe-html-DCngccIA.js";var A={elem:"svg",attrs:{xmlns:"http://www.w3.org/2000/svg",viewBox:"0 0 32 32",fill:"currentColor",width:16,height:16},content:[{elem:"path",attrs:{"stroke-width":"0",d:"m19,22v-2h1v-7h-1v-2h4v2h-1v7h1v2h-4Z"}},{elem:"path",attrs:{"stroke-width":"0",d:"m15.5005,22h2l-3.5005-11h-3l-3.4966,11h1.9988l.6018-2h4.7781l.6184,2Zm-4.7947-4l1.6284-5.4111.2559-.0024,1.6736,5.4136h-3.5579Z"}},{elem:"path",attrs:{"stroke-width":"0",d:"M32 4 28 4 28 0 26 0 26 4 22 4 22 6 26 6 26 10 28 10 28 6 32 6 32 4z"}},{elem:"path",attrs:{"stroke-width":"0",d:"M30 12H32V14H30z"}},{elem:"path",attrs:{"stroke-width":"0",d:"M18 0H20V2H18z"}},{elem:"path",attrs:{"stroke-width":"0",d:"M32 32 0 32 0 0 14 0 14 2 2 2 2 30 30 30 30 18 32 18 32 32z"}}],name:"ai-generate",size:16};const T=b.create({name:"markAI",addOptions(){return{HTMLAttributes:{class:"ai-processing"}}},parseHTML(){return[{tag:"span.ai-processing"}]},renderHTML({HTMLAttributes:t}){return["span",w(this.options.HTMLAttributes,t),0]},addCommands(){return{setMarkAI:()=>({commands:t})=>t.setMark(this.name,void 0,{addToHistory:!1}),unsetMarkAI:()=>({commands:t})=>t.unsetMark(this.name,{addToHistory:!1})}}}),M={name:"ai-refactoring",toolbarRender:(t,r="md")=>{if(!t||t.state.selection.empty)return p``;const o=u(),s=u(),l=async()=>{o.value&&(o.value.open=!1);const{from:e,to:n}=t.state.selection,m=t.state.doc.textBetween(e,n," ");if(!m.trim())return;const a=t.state.tr;a.addMark(e,n,t.schema.marks.markAI.create()),a.setMeta("addToHistory",!1),a.setMeta("preventUpdate",!1),t.view.dispatch(a),t.commands.setTextSelection(n),t.commands.focus();const v=await k(m),c=t.state.tr;c.removeMark(e,n,t.schema.marks.markAI),c.setMeta("addToHistory",!1),t.view.dispatch(c),t.chain().focus().setTextSelection({from:e,to:n}).deleteSelection().insertContent(v).run();const f=t.state.selection.to;t.commands.setTextSelection(f),s.value&&(s.value.value="")},g=()=>{if(o.value){const e=o.value.open;o.value.open=!e,!e&&s.value&&setTimeout(()=>{s.value?.focus()},0)}};return p`
      <style>
        .ai-prompt-popover {
          display: flex;
        }
        .ai-prompt-popover cds-text-input {
          --cds-border-strong: transparent;
          flex: 1;
        }
      </style>
      <div class="clabs-wysiwyg__toolbar-group">
        <cds-layer level="1">
          <cds-popover ${d(o)} tabtip align="bottom" autoalign>
            <cds-icon-button
              kind="ghost"
              caret
              autoalign
              .size=${r}
              @click=${g}>
              ${h(A,{slot:"icon",tabIndex:"-1"})}
              <span slot="tooltip-content">AI Generate</span>
            </cds-icon-button>
            <cds-popover-content slot="content">
              <div class="ai-prompt-popover">
                <cds-text-input
                  .size=${r}
                  hide-label
                  ${d(s)}
                  placeholder="Enter prompt"
                  @keydown=${e=>{e.key==="Enter"&&l()}}>
                </cds-text-input>
                <cds-icon-button
                  kind="primary"
                  .size=${r}
                  @click=${l}>
                  ${h(x,{slot:"icon"})}
                  <span slot="tooltip-content">Apply</span>
                </cds-icon-button>
              </div>
            </cds-popover-content>
          </cds-popover>
        </cds-layer>
      </div>
    `}},ut={title:"Components/Wysiwyg/Customizations",tags:["squad","incubating"],component:"clabs-wysiwyg",argTypes:{toolbarSize:{control:"select",options:["sm","md","lg"]}},args:{toolbarSize:"md",content:`
      <h2>AI-Powered Editing</h2>
      <p>Select text and click the AI button to transform it.</p>
      <h3>Example: Plain Text to List</h3>
      <p>Benefits of cloud computing: scalability, cost efficiency, flexibility, automatic updates, disaster recovery, security, collaboration, competitive edge</p>
      <h3>Example: Text Enhancement</h3>
      <p>The quick brown fox jumps over the lazy dog.</p>
      <br>
      <hr>
      <p><strong>Note:</strong> This is a simulated story for demonstration purposes and does not require a prompt. In a real product implementation, the prompt, selected text, and the entire content can be sent to your backend AI service to generate a real AI response.</p>
      <p>This example demonstrates simplified custom extension. See also: <a target="_blank" rel="noopener noreferrer" href="https://tiptap.dev/docs/content-ai/getting-started/overview">Build AI-powered editors</a></p>
    `},decorators:[t=>p`
      <style>
        #main-content {
          block-size: 100dvh;
        }
      </style>
      ${t()}
    `]},i={render:t=>{const r=[...y,T,M];return p`
      <clabs-wysiwyg
        .extensions=${r}
        .content=${t.content}
        toolbar-size=${t.toolbarSize}
        @content-change=${o=>{console.log("content-change",o)}}></clabs-wysiwyg>
    `}};i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  /**
   * Render story
   * @param {object} args - Story args
   * @returns {TemplateResult} Template
   */
  render: args => {
    const extensions = [...allExtensions, MarkAI, AIRefactoring];
    return html\`
      <clabs-wysiwyg
        .extensions=\${extensions}
        .content=\${args.content}
        toolbar-size=\${args.toolbarSize}
        @content-change=\${e => {
      console.log('content-change', e);
    }}></clabs-wysiwyg>
    \`;
  }
}`,...i.parameters?.docs?.source}}};const ht=["AIPoweredEditing"];export{i as AIPoweredEditing,ht as __namedExportsOrder,ut as default};
