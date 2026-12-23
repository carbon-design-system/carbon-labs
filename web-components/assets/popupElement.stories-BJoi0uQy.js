import"./popupElement-DpyHcZtv.js";import{b as o}from"./iframe-Bn0K1qRF.js";import"./property-9QPqq5L3.js";import"./state-DWwPpivY.js";import"./unsafe-html-Cew76Es-.js";import"./directive-jorct-Oe.js";import"./16-D5maUdCH.js";import"./icon-loader-BdKEXH8f.js";import"./index-C98ZmxLl.js";import"./button-CG22cbjb.js";import"./decorate-CpR45XrY.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./class-map-DCGX0wl1.js";import"./if-defined-DAJpkFv7.js";import"./button-skeleton-C3NQXyzO.js";import"./textarea-skeleton-CB2q822K.js";import"./if-non-empty-D4z7j_yF.js";import"./text-input-CWc13LKy.js";import"./collection-helpers-CZMNkt7h.js";import"./dropdown-skeleton-DAAM6alu.js";import"./definition-tooltip-D0-N8_nX.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./link-pIfmTY5r.js";import"./icon-button-_LhjRH-y.js";import"./operational-tag-BAWjPCBX.js";import"./16-BPoVlCYQ.js";import"./settings-D3xmXH_j.js";import"./radio-button-skeleton-DCnWTtei.js";import"./radio-group-manager-BQxoLa7_.js";import"./checkbox-skeleton-DCb3tStH.js";import"./16-DvgjsF02.js";import"./16-hRAwM-Pz.js";import"./preload-helper-PPVm8Dsz.js";const j={title:"Components/AI Components/Feedback"},i={title:"Example text",tags:["A","random long text to text label length to the ends of the component","lorem ipsum dolor","lorem ipsum dolor"],prompt:"What was unsatisfactory about this response?",responsePlaceholder:"Describe issues with this response",dataCollectionTitle:"I allow IBm to collect my feedback",enableDataCollectionCheck:!0,disclaimer:"Lorem ipsum dolor sit amet, di os consectetur adipiscing elit, sed doeiusmod tempor incididunt ut fsil labore et dolore magna aliqua."},l={title:"Hate speech violation",prompt:"Help us do better",responsePlaceholder:"Describe issues with this response",disableTextArea:!0,description:"Select the severity of this violation and provide details if needed",radioTitle:"Severity",radioButtons:[{value:0,text:"mild"},{value:1,text:"concerning"},{value:2,text:"elevated"},{value:3,text:"serious"},{value:5,text:"very serious"}],model:{name:"granite.13.chat.v2",url:"https://www.google.com"},dataCollectionTitle:"I allow IBM to collect my feedback",enableDataCollectionCheck:!1},e="position:relative;width: 50%; min-height:500px;",t={render:()=>o`
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div style="${e}">
        <h4>Default</h4>
        <clabs-chat-popup> </clabs-chat-popup>
      </div>
      <div style="${e}">
        <h4>Custom</h4>
        <clabs-chat-popup
          prompt-title="Custom title"
          text-area-placeholder="Custom placeholder"
          popup-title="Custom title"
          orientation="top"
          .tagList="${'["choice A","choice B","choice B","choice B","choice B", "choice Cddfsk;llkdsklfd"]'}"
          disclaimer="Place your own legal disclaimer here">
        </clabs-chat-popup>
      </div>

      <div style="${e}">
        <h4>Experimental - advanced</h4>
        <clabs-chat-popup .feedbackFormValues="${i}">
        </clabs-chat-popup>
      </div>

      <div style="${e}">
        <h4>Default</h4>
        <clabs-chat-popup custom-policy-mode> </clabs-chat-popup>
      </div>

      <div style="${e}">
        <h4>Hate speech example</h4>
        <clabs-chat-popup .feedbackFormValues="${l}">
        </clabs-chat-popup>
      </div>
    </div>
  `};t.parameters={...t.parameters,docs:{...t.parameters?.docs,source:{originalSource:`{
  /**
   * Renders the template for Storybook
   *
   * @returns {TemplateResult<1>}
   */
  render: () => html\`
    <div style="display:flex;flex-direction:column;gap:16px;">
      <div style="\${customStyle}">
        <h4>Default</h4>
        <clabs-chat-popup> </clabs-chat-popup>
      </div>
      <div style="\${customStyle}">
        <h4>Custom</h4>
        <clabs-chat-popup
          prompt-title="Custom title"
          text-area-placeholder="Custom placeholder"
          popup-title="Custom title"
          orientation="top"
          .tagList="\${'["choice A","choice B","choice B","choice B","choice B", "choice Cddfsk;llkdsklfd"]'}"
          disclaimer="Place your own legal disclaimer here">
        </clabs-chat-popup>
      </div>

      <div style="\${customStyle}">
        <h4>Experimental - advanced</h4>
        <clabs-chat-popup .feedbackFormValues="\${defExample}">
        </clabs-chat-popup>
      </div>

      <div style="\${customStyle}">
        <h4>Default</h4>
        <clabs-chat-popup custom-policy-mode> </clabs-chat-popup>
      </div>

      <div style="\${customStyle}">
        <h4>Hate speech example</h4>
        <clabs-chat-popup .feedbackFormValues="\${hateExample}">
        </clabs-chat-popup>
      </div>
    </div>
  \`
}`,...t.parameters?.docs?.source}}};const z=["Default"];export{t as Default,z as __namedExportsOrder,j as default};
