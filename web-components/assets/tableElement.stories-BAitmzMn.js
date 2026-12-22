import"./tableElement-zjxzQZMh.js";import{b as n}from"./iframe-DrdSKFYp.js";import"./property-BpRL0vj2.js";import"./state-Cfmu8xzI.js";import"./collection-helpers-CZMNkt7h.js";import"./host-listener-DN1-XIwx.js";import"./decorate-CpR45XrY.js";import"./query-BYlH-2gt.js";import"./icon-loader-DgW2sYiw.js";import"./index-D5DxN3b0.js";import"./directive-jorct-Oe.js";import"./unsafe-html-C5Bi22ng.js";import"./focus-WUFgLhGE.js";import"./class-map-D8UcV3RY.js";import"./checkbox-skeleton-DGaIGUfg.js";import"./if-defined-DqzaceeI.js";import"./16-DeKHrdu0.js";import"./radio-button-skeleton-DnziocNJ.js";import"./radio-group-manager-BQxoLa7_.js";import"./16-z4EPQvwm.js";import"./search-OINaU92U.js";import"./if-non-empty-3vDFaHt3.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";const J={title:"Components/AI Components/Table"},e={render:()=>n` <clabs-chat-table
      content="Name,Age,Occupation,Location,State
Jerry,35,Comedian,Upper east side,NY
George,35,Unemployed,Queens,NY
Elaine,32,Publisher,Midtown,NY
Kramer,36,Unknown,Upper east side,NY">
    </clabs-chat-table>`};function p(r,a){const o=()=>Math.random().toString(36).substring(7),s=()=>Math.random()<.5?(Math.random()*100).toFixed(2):o(),m=Array.from({length:r},o).join(","),i=Array.from({length:a},()=>Array.from({length:r},s).join(",")).join(`
`);return m+`
`+i}const c=p(10,50),t={render:()=>n` <clabs-chat-table content="${c}" max-height="400px">
    </clabs-chat-table>`};e.parameters={...e.parameters,docs:{...e.parameters?.docs,source:{originalSource:`{
  /**
   * Renders the template for Storybook
   *
   * @returns {TemplateResult<1>}
   */
  render: () => html\` <clabs-chat-table
      content="Name,Age,Occupation,Location,State
Jerry,35,Comedian,Upper east side,NY
George,35,Unemployed,Queens,NY
Elaine,32,Publisher,Midtown,NY
Kramer,36,Unknown,Upper east side,NY">
    </clabs-chat-table>\`
}`,...e.parameters?.docs?.source}}};t.parameters={...t.parameters,docs:{...t.parameters?.docs,source:{originalSource:`{
  /**
   * Renders the template for Storybook
   *
   * @returns {TemplateResult<1>}
   */
  render: () => html\` <clabs-chat-table content="\${randTable}" max-height="400px">
    </clabs-chat-table>\`
}`,...t.parameters?.docs?.source}}};const K=["Default","SizeTest"];export{e as Default,t as SizeTest,K as __namedExportsOrder,J as default};
