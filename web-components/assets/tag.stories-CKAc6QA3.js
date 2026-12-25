import{n as p,t as y}from"./property-DSKA9Ef1.js";import{i as h,c as x,b as f}from"./iframe-DaU3eNoC.js";import"./definition-tooltip-BIpEGCUG.js";import{s as u}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./decorate-CpR45XrY.js";import"./host-listener-DN1-XIwx.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./class-map-CXv_M3zs.js";import"./directive-jorct-Oe.js";import"./state-CFs0Sa9w.js";const m=h`:host(clabs-tag){display:flex;justify-content:center;padding:96px 48px;background-color:#222}:host(clabs-tag) .clabs--tag-container{position:relative;display:inline-block}:host(clabs-tag) .clabs--tag-button{display:inline-block;box-sizing:border-box;padding:16px;border-width:0;border-style:none;background-color:#525252;block-size:48px;border-image:none;border-inline-start:4px solid var(--border-color, #67ba6e);color:#fff;font-size:18px;line-height:inherit}:host(clabs-tag) .clabs--tag-button:focus,:host(clabs-tag) .clabs--tag-button:active{outline:2px solid #ffffff;outline-offset:-2px}:host(clabs-tag) .clabs--tag-button:hover{background-color:#393939}:host(clabs-tag) .clabs--tag-button:active{background-color:#262626}:host(clabs-tag) .clabs--tag-button:hover,:host(clabs-tag) .clabs--tag-button:focus{cursor:pointer}:host(clabs-tag) .tooltip{position:absolute;z-index:1;padding:1rem;border-radius:2px;background-color:#333;color:#fff;inset-block-start:100%;inset-inline-start:50%;margin-block-start:10px;opacity:0;text-align:center;transform:translate(-50%);visibility:hidden;white-space:nowrap}:host(clabs-tag) .tooltip:after{position:absolute;border-width:5px;border-style:solid;border-color:#333333 transparent transparent;content:"";inset-block-start:-10px;inset-inline-start:50%;transform:scaleY(-1)}:host(clabs-tag) .clabs--tag-container:hover .tooltip{opacity:1;visibility:visible}`;var v=Object.defineProperty,b=(e,o,i,s)=>{for(var t=void 0,r=e.length-1,a;r>=0;r--)(a=e[r])&&(t=a(o,i,t)||t);return t&&v(o,i,t),t};const d=class d extends x{updated(o){super.updated(o),o.has("color")&&(this.color==="red"?this.style.setProperty("--border-color","#fa4d56"):this.color==="magenta"?this.style.setProperty("--border-color","#ee5396"):this.color==="purple"?this.style.setProperty("--border-color","#a56eff"):this.color==="blue"?this.style.setProperty("--border-color","#4589ff"):this.color==="cyan"?this.style.setProperty("--border-color","#1192e8"):this.color==="teal"?this.style.setProperty("--border-color","#009d9a"):this.color==="green"?this.style.setProperty("--border-color","#24a148"):this.color==="gray"?this.style.setProperty("--border-color","#8d8d8d"):this.color==="cool-gray"?this.style.setProperty("--border-color","#878d96"):this.color==="warm-gray"?this.style.setProperty("--border-color","#8f8b8b"):this.style.setProperty("--border-color","#24a148"))}handleClick(){this.dispatchEvent(new CustomEvent("tag-click",{detail:{message:"Tag clicked"}}))}};d.styles=m;let l=d;b([p({attribute:"text",type:String})],l.prototype,"text");b([p({attribute:"color",type:String})],l.prototype,"color");b([p({attribute:"tooltip-position",type:String})],l.prototype,"tooltipPosition");b([p({attribute:"tooltip-text",type:String})],l.prototype,"tooltipText");const{stablePrefix:c}=u;function k(e){const{text:o,color:i,tooltipPosition:s,tooltipText:t,handleClick:r}=e;return f` <div class="${c}--tag">
    <div class="${c}--tag-container">
      <cds-tooltip align="${s}">
        <button
          class="${c}--tag-button ${c}--tag-tooltip-trigger"
          color="${i}"
          tooltip-position="${s}"
          @click="${r}">
          <slot>${o}</slot>
        </button>
        <cds-tooltip-content id="content"> ${t} </cds-tooltip-content>
      </cds-tooltip>
    </div>
  </div>`}var P=Object.getOwnPropertyDescriptor,$=(e,o,i,s)=>{for(var t=s>1?void 0:s?P(o,i):o,r=e.length-1,a;r>=0;r--)(a=e[r])&&(t=a(t)||t);return t};const{stablePrefix:T}=u;let g=class extends l{render(){return k(this)}};g=$([y(`${T}-tag`)],g);const{action:C}=__STORYBOOK_MODULE_ACTIONS__,I={title:"Components/Research/Tag",component:"clabs-tag"},_={text:"Default tag text",color:"green",tooltipPosition:"bottom",tooltipText:"Default tooltip text",onClick:C("tag-click")},w={text:{control:{type:"text"},description:"Text inside the tag"},color:{control:{type:"select"},options:["red","magenta","purple","blue","cyan","teal","green","gray","cool-gray","warm-gray"],description:"Left border color"},tooltipPosition:{control:{type:"radio"},options:["top","left","right","bottom"],description:"Tooltip position relative to the tag"},tooltipText:{control:{type:"text"},description:"Text inside the tooltip"},"tooltip-position":{table:{disable:!0}},"tooltip-text":{table:{disable:!0}},onClick:{table:{disable:!0}}},n={argTypes:w,args:_,render:({text:e,color:o,tooltipPosition:i,tooltipText:s,onClick:t})=>f` <clabs-tag
      color=${o}
      tooltip-position=${i}
      tooltip-text=${s}
      @tag-click=${t}
      >${e}</clabs-tag
    >`};n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  argTypes: defaultControls,
  args: defaultArgs,
  /**
   * Renders the template for Storybook
   * @param {string} text - text
   * @param {string} color - color
   * @param {string} tooltipPosition - tooltip position
   * @param {string} tooltipText - tooltip text
   * @param {function} onClick - onclick
   * @returns {TemplateResult<1>}
   */
  render: ({
    text,
    color,
    tooltipPosition,
    tooltipText,
    onClick
  }) => html\` <clabs-tag
      color=\${color}
      tooltip-position=\${tooltipPosition}
      tooltip-text=\${tooltipText}
      @tag-click=\${onClick}
      >\${text}</clabs-tag
    >\`
}`,...n.parameters?.docs?.source},description:{story:`More on writing stories with args: https://storybook.js.org/docs/web-components/writing-stories/args

@type {{args: {label: string}, render: (function(*): TemplateResult<1>)}}`,...n.parameters?.docs?.description}}};const K=["Default"];export{n as Default,K as __namedExportsOrder,I as default};
