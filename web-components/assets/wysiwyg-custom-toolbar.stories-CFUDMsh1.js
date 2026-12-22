import{b as i}from"./iframe-DrdSKFYp.js";import{c as u,a as m,b as d,d as p,B as b}from"./story-helpers-C-e0ffMs.js";import"./icon-button-BTPDyXVd.js";import{i as g}from"./icon-loader-DgW2sYiw.js";import{_ as w}from"./16-CFWVrbao.js";import"./preload-helper-PPVm8Dsz.js";import"./property-BpRL0vj2.js";import"./ref-qTWffRZk.js";import"./async-directive-CKrAtKuQ.js";import"./directive-jorct-Oe.js";import"./search-skeleton-DUH90iQ5.js";import"./decorate-CpR45XrY.js";import"./search-OINaU92U.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-3vDFaHt3.js";import"./if-defined-DqzaceeI.js";import"./class-map-D8UcV3RY.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./16-CG9Nr_Yl.js";import"./dropdown-skeleton-DL9Xkw1t.js";import"./definition-tooltip-HBooMUkE.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-Cfmu8xzI.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./16-D2D2BmgD.js";import"./text-input-BjU4fksM.js";import"./button-GxoLRxPw.js";import"./button-skeleton-DVX11DIV.js";import"./operational-tag-BHwktw1K.js";import"./16-hRAwM-Pz.js";import"./16-6kc5uvIN.js";import"./16-iEvmxbCa.js";import"./index-D5DxN3b0.js";import"./unsafe-html-C5Bi22ng.js";const y=m.find(t=>t.name==="tables"),n={...y,toolbarRender:(t,e="md")=>(n.editor=t,i`
      <div class="${b}__toolbar-group">
        <cds-icon-button
          kind="secondary"
          .size=${e}
          ?disabled=${!t?.can().insertTable()}
          @click=${()=>t?.chain().focus().insertTable({rows:3,cols:3,withHeaderRow:!0}).run()}>
          ${g(w,{slot:"icon"})}
          <span slot="tooltip-content">Insert Table</span>
        </cds-icon-button>
      </div>
    `)},x=t=>i`
  <div class="context-menu">
    <button @click=${e=>t(e,"addRowBefore")}>
      Add Row Before
    </button>
    <button @click=${e=>t(e,"addRowAfter")}>Add Row After</button>
    <button data-delete @click=${e=>t(e,"deleteRow")}>
      Delete Row
    </button>
    <hr />
    <button @click=${e=>t(e,"addColumnBefore")}>
      Add Column Before
    </button>
    <button @click=${e=>t(e,"addColumnAfter")}>
      Add Column After
    </button>
    <button data-delete @click=${e=>t(e,"deleteColumn")}>
      Delete Column
    </button>
    <hr data-divider />
    <button data-action="merge" @click=${e=>t(e,"mergeCells")}>
      Merge Cells
    </button>
    <button data-action="split" @click=${e=>t(e,"splitCell")}>
      Split Cell
    </button>
    <hr data-divider />
    <button data-delete @click=${e=>t(e,"deleteTable")}>
      Delete Table
    </button>
  </div>
`,se={title:"Components/Wysiwyg/Customizations",tags:["squad","incubating"],component:"clabs-wysiwyg",argTypes:{toolbarSize:{control:"select",options:["sm","md","lg"],description:"Toolbar button size"},content:{control:"text",description:"Initial content of the editor"}},args:{toolbarSize:"md",content:u},decorators:[t=>i`
      <style>
        #main-content {
          block-size: 100dvh;
        }
        ${p}
      </style>
      ${t()}
    `]},s={render:t=>{const e=m.map(o=>o.name==="tables"?n:o);return requestAnimationFrame(()=>{const o=document.querySelector(".context-menu"),r=document.querySelector("clabs-wysiwyg")?.shadowRoot?.querySelector(".ProseMirror");if(!r||!o||!n.editor||r.dataset.contextMenu)return;r.dataset.contextMenu="initialized";const c=d(n.editor,o);r.addEventListener("contextmenu",a=>{a.target.closest("table")&&(a.preventDefault(),c.showMenu(a.pageX,a.pageY))}),document.addEventListener("click",()=>o.classList.remove("open")),n.menuManager=c}),i`
      <clabs-wysiwyg
        .extensions=${e}
        .content=${t.content}
        @content-change=${o=>{console.log("content-change",o)}}
        toolbar-size=${t.toolbarSize}></clabs-wysiwyg>
      ${x((o,l)=>n.menuManager?.runAction(o,l))}
    `}};s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  /**
   * Render story
   * @param {object} args - Story args
   * @returns {TemplateResult} Template
   */
  render: args => {
    // Create extensions with custom table toolbar
    const extensions = allExtensions.map(ext => ext.name === 'tables' ? CustomTable : ext);

    // Setup context menu after render
    requestAnimationFrame(() => {
      const menu = document.querySelector('.context-menu');
      const wysiwyg = document.querySelector('clabs-wysiwyg');
      const editorEl = wysiwyg?.shadowRoot?.querySelector('.ProseMirror');
      if (!editorEl || !menu || !CustomTable.editor || editorEl.dataset.contextMenu) {
        return;
      }
      editorEl.dataset.contextMenu = 'initialized';
      const menuManager = createContextMenuManager(CustomTable.editor, menu);

      // Handle right-click on tables
      editorEl.addEventListener('contextmenu', evt => {
        if (!evt.target.closest('table')) {
          return;
        }
        evt.preventDefault();
        menuManager.showMenu(evt.pageX, evt.pageY);
      });

      // Close menu on click outside
      document.addEventListener('click', () => menu.classList.remove('open'));

      // Store for context menu buttons
      CustomTable.menuManager = menuManager;
    });
    return html\`
      <clabs-wysiwyg
        .extensions=\${extensions}
        .content=\${args.content}
        @content-change=\${e => {
      console.log('content-change', e);
    }}
        toolbar-size=\${args.toolbarSize}></clabs-wysiwyg>
      \${renderContextMenu((e, action) => CustomTable.menuManager?.runAction(e, action))}
    \`;
  }
}`,...s.parameters?.docs?.source}}};const ie=["CustomTableToolbar"];export{s as CustomTableToolbar,ie as __namedExportsOrder,se as default};
