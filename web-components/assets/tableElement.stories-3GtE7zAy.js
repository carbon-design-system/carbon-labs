import"./tableElement-CIQJSPDr.js";import{b as n}from"./iframe-CaeWdkjg.js";import"./property-C1eMfKue.js";import"./state-DFSvYV_T.js";import"./collection-helpers-CZMNkt7h.js";import"./host-listener-DN1-XIwx.js";import"./decorate-CpR45XrY.js";import"./query-BYlH-2gt.js";import"./icon-loader-DToouwCW.js";import"./index-5ye9LRw6.js";import"./directive-jorct-Oe.js";import"./unsafe-html-Cxs7-7yo.js";import"./focus-WUFgLhGE.js";import"./class-map-C7ctsU8h.js";import"./checkbox-skeleton-D9i5vkrN.js";import"./if-defined-6F1txSag.js";import"./16-DeKHrdu0.js";import"./radio-button-skeleton-CxWzkym1.js";import"./radio-group-manager-BQxoLa7_.js";import"./16-z4EPQvwm.js";import"./search-Bfgf9avI.js";import"./if-non-empty-b2_pzYb-.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";const J={title:"Components/AI Components/Table"},e={render:()=>n` <clabs-chat-table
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
