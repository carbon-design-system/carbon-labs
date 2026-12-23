import{b as r}from"./iframe-CaeWdkjg.js";import{e as c,a as i}from"./story-helpers-CR4Pk3VN.js";import"./button-1KmlpRoF.js";import"./button-skeleton-vRIb_0Ed.js";import"./preload-helper-PPVm8Dsz.js";import"./property-C1eMfKue.js";import"./ref-DZTdnOG_.js";import"./async-directive-Db8x1BqE.js";import"./directive-jorct-Oe.js";import"./search-skeleton-R2nIl4zW.js";import"./decorate-CpR45XrY.js";import"./search-Bfgf9avI.js";import"./icon-loader-DToouwCW.js";import"./index-5ye9LRw6.js";import"./unsafe-html-Cxs7-7yo.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-b2_pzYb-.js";import"./if-defined-6F1txSag.js";import"./class-map-C7ctsU8h.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./16-CG9Nr_Yl.js";import"./icon-button-lFG_TWo7.js";import"./definition-tooltip-0VYFb7hU.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-DFSvYV_T.js";import"./dropdown-skeleton-BdX3WVMM.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./16-CFWVrbao.js";import"./16-D2D2BmgD.js";import"./text-input-DVSCJQrz.js";import"./operational-tag-C-raWqEI.js";import"./16-hRAwM-Pz.js";import"./16-6kc5uvIN.js";import"./16-iEvmxbCa.js";const U={title:"Components/Wysiwyg",tags:["squad","incubating"],component:"clabs-wysiwyg",argTypes:{toolbarSize:{control:"select",options:["sm","md","lg"],description:"Toolbar button size"},content:{control:"text",description:"Initial content of the editor"}},args:{toolbarSize:"md",content:c},decorators:[t=>r`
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
