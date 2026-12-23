import{b as r}from"./iframe-BGoPs5UD.js";import{e as c,a as i}from"./story-helpers-BYPLXD1P.js";import"./button-JEFJ3q2V.js";import"./button-skeleton-D90i055R.js";import"./preload-helper-PPVm8Dsz.js";import"./property-Cj1r6fk7.js";import"./ref-B5jys1ZZ.js";import"./async-directive-C8vQrcka.js";import"./directive-jorct-Oe.js";import"./search-skeleton-C6KalbQr.js";import"./decorate-CpR45XrY.js";import"./search-CF4FqJxp.js";import"./icon-loader-eiTfnTH6.js";import"./index-DD71omwN.js";import"./unsafe-html-DCngccIA.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-DkFrUqmo.js";import"./if-defined-DThG3Xt6.js";import"./class-map-CxjRk31W.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./16-CG9Nr_Yl.js";import"./icon-button-CrujGXXb.js";import"./definition-tooltip-ByPh9Wuf.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-BSO-ZOkB.js";import"./dropdown-skeleton-BFNbFw-b.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./16-CFWVrbao.js";import"./16-D2D2BmgD.js";import"./text-input-CAteZmw_.js";import"./operational-tag-Bhn-DSuX.js";import"./16-hRAwM-Pz.js";import"./16-6kc5uvIN.js";import"./16-iEvmxbCa.js";const U={title:"Components/Wysiwyg",tags:["squad","incubating"],component:"clabs-wysiwyg",argTypes:{toolbarSize:{control:"select",options:["sm","md","lg"],description:"Toolbar button size"},content:{control:"text",description:"Initial content of the editor"}},args:{toolbarSize:"md",content:c},decorators:[t=>r`
      <style>
        #main-content {
          block-size: 100dvh;
        }
      </style>
      ${t()}
    `],parameters:{docs:{description:{component:"WYSIWYG Editor component built with TipTap"}}}},o={render:t=>r`
      <clabs-wysiwyg
        .extensions=${i}
        .content=${t.content}
        @content-change=${n=>{console.log("content-change",n)}}
        toolbar-size=${t.toolbarSize}>
      </clabs-wysiwyg>
    `},e={render:t=>{const n=i.map(({toolbarRender:s,...a})=>a);return r`
      <clabs-wysiwyg
        .extensions=${n}
        .content=${t.content}
        @content-change=${s=>{console.log("content-change",s)}}
        toolbar-size=${t.toolbarSize}>
      </clabs-wysiwyg>
    `}};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  /**
   * Render the WYSIWYG editor with all extensions
   * @param {object} args - Story arguments
   * @returns {TemplateResult} Template result
   */
  render: args => {
    return html\`
      <clabs-wysiwyg
        .extensions=\${allExtensions}
        .content=\${args.content}
        @content-change=\${e => {
      console.log('content-change', e);
    }}
        toolbar-size=\${args.toolbarSize}>
      </clabs-wysiwyg>
    \`;
  }
}`,...o.parameters?.docs?.source},description:{story:"Default story with all extensions enabled and comprehensive demo content",...o.parameters?.docs?.description}}};e.parameters={...e.parameters,docs:{...e.parameters?.docs,source:{originalSource:`{
  /**
   * Render the WYSIWYG editor without toolbar
   * @param {object} args - Story arguments
   * @returns {TemplateResult} Template result
   */
  render: args => {
    // Strip toolbarRender from extensions to hide toolbar
    const extensionsForEditor = allExtensions.map(({
      toolbarRender: _toolbarRender,
      ...extension
    }) => extension);
    return html\`
      <clabs-wysiwyg
        .extensions=\${extensionsForEditor}
        .content=\${args.content}
        @content-change=\${e => {
      console.log('content-change', e);
    }}
        toolbar-size=\${args.toolbarSize}>
      </clabs-wysiwyg>
    \`;
  }
}`,...e.parameters?.docs?.source},description:{story:"Editor without toolbar - extensions are used but toolbar is hidden",...e.parameters?.docs?.description}}};const V=["Default","NoToolbar"];export{o as Default,e as NoToolbar,V as __namedExportsOrder,U as default};
