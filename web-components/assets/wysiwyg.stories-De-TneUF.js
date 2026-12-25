import{b as r}from"./iframe-DaU3eNoC.js";import{e as c,a as i}from"./story-helpers-BrbIn4OF.js";import"./button-uuchUaeQ.js";import"./button-skeleton-DCtNjscS.js";import"./preload-helper-PPVm8Dsz.js";import"./property-DSKA9Ef1.js";import"./ref-D9e3JN8k.js";import"./async-directive-C44VeDWH.js";import"./directive-jorct-Oe.js";import"./search-skeleton-BHfFxhy8.js";import"./decorate-CpR45XrY.js";import"./search-DL10_8UF.js";import"./icon-loader-DFyfK_0-.js";import"./index-6f004HjO.js";import"./unsafe-html-DdffmvgM.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-CWB_mko1.js";import"./if-defined-CungHBqn.js";import"./class-map-CXv_M3zs.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./16-CG9Nr_Yl.js";import"./icon-button-BI6zmqVL.js";import"./definition-tooltip-BIpEGCUG.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-CFs0Sa9w.js";import"./dropdown-skeleton-CAav1n5y.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./16-CFWVrbao.js";import"./16-D2D2BmgD.js";import"./text-input-CGWqwN_J.js";import"./operational-tag-BCMcI_ID.js";import"./16-hRAwM-Pz.js";import"./16-6kc5uvIN.js";import"./16-iEvmxbCa.js";const U={title:"Components/Wysiwyg",tags:["squad","incubating"],component:"clabs-wysiwyg",argTypes:{toolbarSize:{control:"select",options:["sm","md","lg"],description:"Toolbar button size"},content:{control:"text",description:"Initial content of the editor"}},args:{toolbarSize:"md",content:c},decorators:[t=>r`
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
