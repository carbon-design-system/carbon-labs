import"./popupElement-Beq1kdCj.js";import{b as o}from"./iframe-DaU3eNoC.js";import"./property-DSKA9Ef1.js";import"./state-CFs0Sa9w.js";import"./unsafe-html-DdffmvgM.js";import"./directive-jorct-Oe.js";import"./16-D5maUdCH.js";import"./icon-loader-DFyfK_0-.js";import"./index-6f004HjO.js";import"./button-uuchUaeQ.js";import"./decorate-CpR45XrY.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./class-map-CXv_M3zs.js";import"./if-defined-CungHBqn.js";import"./button-skeleton-DCtNjscS.js";import"./textarea-skeleton-p736hD_4.js";import"./if-non-empty-CWB_mko1.js";import"./text-input-CGWqwN_J.js";import"./collection-helpers-CZMNkt7h.js";import"./dropdown-skeleton-CAav1n5y.js";import"./definition-tooltip-BIpEGCUG.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./16-DeKHrdu0.js";import"./16-D0aIqdwb.js";import"./16-C2f9e6nj.js";import"./link-B12gZdwz.js";import"./icon-button-BI6zmqVL.js";import"./operational-tag-BCMcI_ID.js";import"./16-BPoVlCYQ.js";import"./settings-D3xmXH_j.js";import"./radio-button-skeleton-BDQD9Bjm.js";import"./radio-group-manager-BQxoLa7_.js";import"./checkbox-skeleton-DsACT2NS.js";import"./16-DvgjsF02.js";import"./16-hRAwM-Pz.js";import"./preload-helper-PPVm8Dsz.js";const j={title:"Components/AI Components/Feedback"},i={title:"Example text",tags:["A","random long text to text label length to the ends of the component","lorem ipsum dolor","lorem ipsum dolor"],prompt:"What was unsatisfactory about this response?",responsePlaceholder:"Describe issues with this response",dataCollectionTitle:"I allow IBm to collect my feedback",enableDataCollectionCheck:!0,disclaimer:"Lorem ipsum dolor sit amet, di os consectetur adipiscing elit, sed doeiusmod tempor incididunt ut fsil labore et dolore magna aliqua."},l={title:"Hate speech violation",prompt:"Help us do better",responsePlaceholder:"Describe issues with this response",disableTextArea:!0,description:"Select the severity of this violation and provide details if needed",radioTitle:"Severity",radioButtons:[{value:0,text:"mild"},{value:1,text:"concerning"},{value:2,text:"elevated"},{value:3,text:"serious"},{value:5,text:"very serious"}],model:{name:"granite.13.chat.v2",url:"https://www.google.com"},dataCollectionTitle:"I allow IBM to collect my feedback",enableDataCollectionCheck:!1},e="position:relative;width: 50%; min-height:500px;",t={render:()=>o`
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
