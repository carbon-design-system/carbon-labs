import{t as m}from"./property-C1eMfKue.js";import{b as l}from"./iframe-CaeWdkjg.js";import{C as c}from"./CommonHeader-DeuKV7Cg.js";import"./HybridIpaasHeader-CUmk-nlo.js";import"./LogoutHeader-1dndg25n.js";import"./LogoutTile-CM4ywqTO.js";import{s as d}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./state-DFSvYV_T.js";import"./icon-loader-pXZjIvQZ.js";import"./index-5ye9LRw6.js";import"./directive-jorct-Oe.js";import"./unsafe-html-Cxs7-7yo.js";import"./button-skeleton-C5yFzkxg.js";import"./16-BpKA4nzT.js";import"./16-C2f9e6nj.js";import"./16-BOkopndP.js";import"./16-DvgjsF02.js";import"./16-Dmu1QWqc.js";import"./16-Cr2pWCY7.js";import"./index-DbL2OSfK.js";import"./class-map-C7ctsU8h.js";import"./if-defined-6F1txSag.js";import"./query-BYlH-2gt.js";import"./16-D0aIqdwb.js";import"./16-D5maUdCH.js";import"./16-aE1DZ_SZ.js";import"./floating-ui.dom-BdWhvGDE.js";import"./constant-ChC65Mn4.js";import"./async-directive-Db8x1BqE.js";import"./16-B4-6OwK9.js";import"./16-Bjd1Ud1c.js";import"./16-0nG14jWc.js";class b extends c{}var g=Object.getOwnPropertyDescriptor,h=(r,a,i,s)=>{for(var e=s>1?void 0:s?g(a,i):a,t=r.length-1,n;t>=0;t--)(n=r[t])&&(e=n(e)||e);return e};const{stablePrefix:u}=d;let p=class extends b{};p=h([m(`${u}-global-header`)],p);const X={title:"Components/Global Header",component:"clabs-global-header",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},f={brand:{company:"IBM",product:"Platform"},noAuthHeaderLinks:[{text:"Docs",href:"/docs",carbonIcon:"Document",arialLabel:"Docs"},{href:"/login",text:"Log in",carbonIcon:"Login",arialLabel:"Log in"}]},o={args:{headerProps:f},render:r=>l` <clabs-global-header
      .headerProps="${r.headerProps}"></clabs-global-header>`};o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    headerProps: headerPropsUnauthenticated
  },
  /**
   * Renders the template for Storybook
   * @param {object} args Storybook arguments
   * @returns {TemplateResult<1>}
   */
  render: args => html\` <clabs-global-header
      .headerProps="\${args.headerProps}"></clabs-global-header>\`
}`,...o.parameters?.docs?.source},description:{story:`More on writing stories with args: https://storybook.js.org/docs/web-components/writing-stories/args

@type {{args: {label: string}, render: (function(*): TemplateResult<1>)}}`,...o.parameters?.docs?.description}}};const Y=["Default"];export{o as Default,Y as __namedExportsOrder,X as default};
