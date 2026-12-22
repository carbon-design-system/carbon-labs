import{t as m}from"./property-BpRL0vj2.js";import{b as l}from"./iframe-DrdSKFYp.js";import{C as c}from"./CommonHeader-YkL11Kks.js";import"./HybridIpaasHeader-C2wNo8Le.js";import"./LogoutHeader-BmYb9I3V.js";import"./LogoutTile-ChiFQrtd.js";import{s as d}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./state-Cfmu8xzI.js";import"./icon-loader-e50qyKRf.js";import"./index-D5DxN3b0.js";import"./directive-jorct-Oe.js";import"./unsafe-html-C5Bi22ng.js";import"./button-skeleton-n2N-9eZD.js";import"./16-BpKA4nzT.js";import"./16-C2f9e6nj.js";import"./16-BOkopndP.js";import"./16-DvgjsF02.js";import"./16-Dmu1QWqc.js";import"./16-Cr2pWCY7.js";import"./index-DbL2OSfK.js";import"./class-map-D8UcV3RY.js";import"./if-defined-DqzaceeI.js";import"./query-BYlH-2gt.js";import"./16-D0aIqdwb.js";import"./16-D5maUdCH.js";import"./16-aE1DZ_SZ.js";import"./floating-ui.dom-BdWhvGDE.js";import"./constant-ChC65Mn4.js";import"./async-directive-CKrAtKuQ.js";import"./16-B4-6OwK9.js";import"./16-Bjd1Ud1c.js";import"./16-0nG14jWc.js";class b extends c{}var g=Object.getOwnPropertyDescriptor,h=(r,a,i,s)=>{for(var e=s>1?void 0:s?g(a,i):a,t=r.length-1,n;t>=0;t--)(n=r[t])&&(e=n(e)||e);return e};const{stablePrefix:u}=d;let p=class extends b{};p=h([m(`${u}-global-header`)],p);const X={title:"Components/Global Header",component:"clabs-global-header",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},f={brand:{company:"IBM",product:"Platform"},noAuthHeaderLinks:[{text:"Docs",href:"/docs",carbonIcon:"Document",arialLabel:"Docs"},{href:"/login",text:"Log in",carbonIcon:"Login",arialLabel:"Log in"}]},o={args:{headerProps:f},render:r=>l` <clabs-global-header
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
