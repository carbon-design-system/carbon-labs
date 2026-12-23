import{t as m}from"./property-9QPqq5L3.js";import{b as l}from"./iframe-Bn0K1qRF.js";import{C as c}from"./CommonHeader-BVdp2Cmw.js";import"./HybridIpaasHeader-Ch4YRirs.js";import"./LogoutHeader-DAt2y6_z.js";import"./LogoutTile-CIoy9Uj8.js";import{s as d}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./state-DWwPpivY.js";import"./icon-loader-BXp6J8Yv.js";import"./index-C98ZmxLl.js";import"./directive-jorct-Oe.js";import"./unsafe-html-Cew76Es-.js";import"./button-skeleton-ABwPtSRa.js";import"./16-BpKA4nzT.js";import"./16-C2f9e6nj.js";import"./16-BOkopndP.js";import"./16-DvgjsF02.js";import"./16-Dmu1QWqc.js";import"./16-Cr2pWCY7.js";import"./index-DbL2OSfK.js";import"./class-map-DCGX0wl1.js";import"./if-defined-DAJpkFv7.js";import"./query-BYlH-2gt.js";import"./16-D0aIqdwb.js";import"./16-D5maUdCH.js";import"./16-aE1DZ_SZ.js";import"./floating-ui.dom-BdWhvGDE.js";import"./constant-ChC65Mn4.js";import"./async-directive-CVJAKGed.js";import"./16-B4-6OwK9.js";import"./16-Bjd1Ud1c.js";import"./16-0nG14jWc.js";class b extends c{}var g=Object.getOwnPropertyDescriptor,h=(r,a,i,s)=>{for(var e=s>1?void 0:s?g(a,i):a,t=r.length-1,n;t>=0;t--)(n=r[t])&&(e=n(e)||e);return e};const{stablePrefix:u}=d;let p=class extends b{};p=h([m(`${u}-global-header`)],p);const X={title:"Components/Global Header",component:"clabs-global-header",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},f={brand:{company:"IBM",product:"Platform"},noAuthHeaderLinks:[{text:"Docs",href:"/docs",carbonIcon:"Document",arialLabel:"Docs"},{href:"/login",text:"Log in",carbonIcon:"Login",arialLabel:"Log in"}]},o={args:{headerProps:f},render:r=>l` <clabs-global-header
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
