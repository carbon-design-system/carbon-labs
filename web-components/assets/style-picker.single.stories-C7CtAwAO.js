import{b as s,i as P,D as C}from"./iframe-DrdSKFYp.js";import{_ as u}from"./search-skeleton-DUH90iQ5.js";import{_ as h}from"./16-BOkopndP.js";import{_ as $}from"./16-DOn1njS0.js";import{i as o}from"./icon-loader-DgW2sYiw.js";import"./icon-button-BTPDyXVd.js";import{a as x,S as k,B as l,c as I,i as g,p as O,r as y,b as m}from"./_story.defs-CvFI6lDm.js";import"./link-CAG3Pc7H.js";import{s as _}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./decorate-CpR45XrY.js";import"./property-BpRL0vj2.js";import"./search-OINaU92U.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-3vDFaHt3.js";import"./if-defined-DqzaceeI.js";import"./class-map-D8UcV3RY.js";import"./directive-jorct-Oe.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./index-D5DxN3b0.js";import"./unsafe-html-C5Bi22ng.js";import"./button-GxoLRxPw.js";import"./definition-tooltip-HBooMUkE.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-Cfmu8xzI.js";import"./button-skeleton-DVX11DIV.js";import"./16-Bjd1Ud1c.js";import"./16-BpKA4nzT.js";import"./16-D0aIqdwb.js";import"./16-0nG14jWc.js";import"./radio-group-manager-BQxoLa7_.js";import"./consume-HDN0FlyS.js";import"./16-z4EPQvwm.js";import"./operational-tag-BHwktw1K.js";import"./16-DSflTaDq.js";import"./v4-Dnyct6Ft.js";const{stablePrefix:B,prefix:N}=_,ve={title:"Components/Style Picker/Single",component:"clabs-style-picker",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},T=P`
  .style-picker-story-container {
    margin-inline-start: 20rem;
  }

  .toolbar-layer {
    display: inline-block;
    background-color: var(--cds-layer);
    color: var(--cds-text-primary, #161616);
  }

  .inline-tile-holder {
    margin-top: 0.2rem;
  }

  .inline-tile {
    display: inline-block;
    border-inline-start: 0.25rem solid #0f62fe;
  }

  .inline-tile-header {
    display: flex;
    align-items: start;
    gap: 0.25rem;
  }

  .inline-pictogram-secondary-text {
    margin-top: 0.5rem;
  }
`,S=()=>{const e=document.querySelector(`${B}-style-picker`),n=document.querySelector("#trigger");e?.toggleAttribute("open"),n.setAttribute("aria-expanded",!!e?.hasAttribute("open"))},v=()=>{document.querySelector("#trigger").setAttribute("aria-expanded","false")},E=e=>{const n=e.detail.value,t=document.querySelector(`${N}-tile`);t.style.borderColor=`${n}`},G=e=>{const n=e.detail.value,t=document.getElementById("inline-tile-icon"),i=g.find(d=>d.value===n).renderIcon,a=document.createElement("div");C(i,a),t.innerHTML="",t.appendChild(a.firstElementChild)},H=e=>{const n=e.detail.value,i=O.flatMap(b=>b.items)?.find(b=>b.value===n)?.pictogram,a=document.getElementById("inline-tile-pictogram"),d=y({...i,attrs:{...i.attrs,"aria-label":n}}),f=document.createElement("div");C(d,f),a.innerHTML="",a.appendChild(f.firstElementChild)},L={open:{control:"radio",description:"true if the modal is open"},heading:{control:"text",description:"style picker heading."},align:{control:"select",options:[...x],description:"Specify how the popover should align with the trigger element"},kind:{description:"There are three different variants `'single' | 'flat' | 'disclosed'` ",control:"disabled"},enableSearch:{control:"boolean",description:"Enable search option"},searchCloseButtonLabel:{control:"text"},emptyStateTitle:{control:"text"},emptyStateSubtitle:{control:"text"},searchInputPlaceholder:{control:"text"},searchLabel:{control:"text"}},r={args:{open:!0,heading:"Choose color",align:k.LEFT_TOP,enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:L,render:e=>s`
    <style>
      ${T}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=${e.align}
          ?open=${e.open}
          heading=${e.heading}
          ?loading=${e.isLoading}
          ?enable-search=${e.enableSearch}
          search-close-button-label=${e.searchCloseButtonLabel}
          empty-state-title=${e.emptyStateTitle}
          empty-state-subtitle=${e.emptyStateSubtitle}
          search-label=${e.searchLabel}
          @clabs-style-picker-close=${v}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=${l.GHOST}
            @click=${S}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${o(h,{slot:"icon"})}
            <span slot="tooltip-content">Color palette</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Colors">
            ${I.map(n=>s`<clabs-style-picker-group heading=${n.label}>
                  ${n.items.map(t=>s`
                      <clabs-style-picker-option
                        value=${t.color}
                        label=${t.label}
                        ?selected=${t.label==="Blue 60"}
                        @clabs-style-picker-option-select=${i=>E(i)}>
                        <clabs-style-picker-color
                          color=${t.color}
                          label=${t.label}></clabs-style-picker-color>
                      </clabs-style-picker-option>
                    `)}
                </clabs-style-picker-group> `)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=${l.GHOST}>
          ${o(u,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${l.GHOST}>
          ${o($,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <h6>Primary text</h6>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  `},c={args:{heading:"Choose icon",open:!0,align:k.LEFT_TOP},argTypes:L,render:e=>s`
    <style>
      ${T}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=${e.align}
          ?open=${e.open}
          heading=${e.heading}
          ?loading=${e.isLoading}
          @clabs-style-picker-close=${v}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=${l.GHOST}
            @click=${S}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${o(h,{slot:"icon"})}
            <span slot="tooltip-content">Icon list</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Icons">
            ${g.map(n=>s`
                <clabs-style-picker-option
                  value=${n.value}
                  label=${n.label}
                  ?selected=${n.value==="apple"}
                  @clabs-style-picker-option-select=${t=>G(t)}>
                  <clabs-style-picker-icon>
                    ${n.renderIcon}
                  </clabs-style-picker-icon>
                </clabs-style-picker-option>
              `)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=${l.GHOST}>
          ${o(u,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${l.GHOST}>
          ${o($,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div class="inline-tile-header">
            <span id="inline-tile-icon">${g[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  `},p={args:{heading:"Choose pictogram",open:!0,align:k.LEFT_TOP,enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:L,render:e=>s`
    <style>
      ${T}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=${e.align}
          ?open=${e.open}
          heading=${e.heading}
          ?enable-search=${e.enableSearch}
          ?loading=${e.isLoading}
          search-close-button-label=${e.searchCloseButtonLabel}
          empty-state-title=${e.emptyStateTitle}
          empty-state-subtitle=${e.emptyStateSubtitle}
          search-label=${e.searchLabel}
          @clabs-style-picker-close=${v}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=${l.GHOST}
            @click=${S}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${o(h,{slot:"icon"})}
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-section size="lg" heading="Pictograms">
            ${O.map(n=>s`<clabs-style-picker-group heading=${n.label}>
                  ${n.items.map(t=>s`
                      <clabs-style-picker-option
                        value=${t.value}
                        label=${t.label}
                        ?selected=${t.label==="Bangalore"}
                        @clabs-style-picker-option-select=${i=>H(i)}>
                        ${y({...t.pictogram,attrs:{...t.pictogram.attrs,width:"3rem",height:"3rem","aria-label":t.label}})}
                      </clabs-style-picker-option>
                    `)}
                </clabs-style-picker-group> `)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=${l.GHOST}>
          ${o(u,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${l.GHOST}>
          ${o($,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div id="inline-tile-pictogram">
            ${y({...m,attrs:{...m.attrs,"aria-label":m.name}})}
          </div>
          <br />
          <h6>Primary text</h6>
          <div class="inline-pictogram-secondary-text">
            Secondary text or description
          </div>
          <br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  `};r.parameters={...r.parameters,docs:{...r.parameters?.docs,source:{originalSource:`{
  args: {
    open: true,
    heading: 'Choose color',
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    enableSearch: true,
    searchCloseButtonLabel: 'Clear search input',
    emptyStateTitle: 'No results found',
    emptyStateSubtitle: 'Try a different search',
    searchLabel: 'Search'
  },
  argTypes,
  /**
   * Renders the template for Storybook
   * @param {object} args Storybook arguments
   * @returns {TemplateResult<1>}
   */
  render: args => html\`
    <style>
      \${styles}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=\${args.align}
          ?open=\${args.open}
          heading=\${args.heading}
          ?loading=\${args.isLoading}
          ?enable-search=\${args.enableSearch}
          search-close-button-label=\${args.searchCloseButtonLabel}
          empty-state-title=\${args.emptyStateTitle}
          empty-state-subtitle=\${args.emptyStateSubtitle}
          search-label=\${args.searchLabel}
          @clabs-style-picker-close=\${closed}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=\${BUTTON_KIND.GHOST}
            @click=\${toggleButton}
            aria-expanded="\${args.open}"
            aria-controls="style-picker">
            \${iconLoader(ColorPalette16, {
    slot: 'icon'
  })}
            <span slot="tooltip-content">Color palette</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Colors">
            \${colors.map(group => html\`<clabs-style-picker-group heading=\${group.label}>
                  \${group.items.map(item => html\`
                      <clabs-style-picker-option
                        value=\${item.color}
                        label=\${item.label}
                        ?selected=\${item.label === 'Blue 60'}
                        @clabs-style-picker-option-select=\${ev => changeColor(ev)}>
                        <clabs-style-picker-color
                          color=\${item.color}
                          label=\${item.label}></clabs-style-picker-color>
                      </clabs-style-picker-option>
                    \`)}
                </clabs-style-picker-group> \`)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(TrashCan16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(OverflowMenuVertical16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <h6>Primary text</h6>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  \`
}`,...r.parameters?.docs?.source}}};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    heading: 'Choose icon',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP
  },
  argTypes,
  /**
   * Renders the template for Storybook
   * @param {object} args Storybook arguments
   * @returns {TemplateResult<1>}
   */
  render: args => html\`
    <style>
      \${styles}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=\${args.align}
          ?open=\${args.open}
          heading=\${args.heading}
          ?loading=\${args.isLoading}
          @clabs-style-picker-close=\${closed}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=\${BUTTON_KIND.GHOST}
            @click=\${toggleButton}
            aria-expanded="\${args.open}"
            aria-controls="style-picker">
            \${iconLoader(ColorPalette16, {
    slot: 'icon'
  })}
            <span slot="tooltip-content">Icon list</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Icons">
            \${icons.map(item => html\`
                <clabs-style-picker-option
                  value=\${item.value}
                  label=\${item.label}
                  ?selected=\${item.value === 'apple'}
                  @clabs-style-picker-option-select=\${ev => changeIcon(ev)}>
                  <clabs-style-picker-icon>
                    \${item.renderIcon}
                  </clabs-style-picker-icon>
                </clabs-style-picker-option>
              \`)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(TrashCan16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(OverflowMenuVertical16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div class="inline-tile-header">
            <span id="inline-tile-icon">\${icons[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  \`
}`,...c.parameters?.docs?.source}}};p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    heading: 'Choose pictogram',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    enableSearch: true,
    searchCloseButtonLabel: 'Clear search input',
    emptyStateTitle: 'No results found',
    emptyStateSubtitle: 'Try a different search',
    searchLabel: 'Search'
  },
  argTypes,
  /**
   * Renders the template for Storybook
   * @param {object} args Storybook arguments
   * @returns {TemplateResult<1>}
   */
  render: args => html\`
    <style>
      \${styles}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=\${args.align}
          ?open=\${args.open}
          heading=\${args.heading}
          ?enable-search=\${args.enableSearch}
          ?loading=\${args.isLoading}
          search-close-button-label=\${args.searchCloseButtonLabel}
          empty-state-title=\${args.emptyStateTitle}
          empty-state-subtitle=\${args.emptyStateSubtitle}
          search-label=\${args.searchLabel}
          @clabs-style-picker-close=\${closed}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=\${BUTTON_KIND.GHOST}
            @click=\${toggleButton}
            aria-expanded="\${args.open}"
            aria-controls="style-picker">
            \${iconLoader(ColorPalette16, {
    slot: 'icon'
  })}
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-section size="lg" heading="Pictograms">
            \${pictograms.map(group => html\`<clabs-style-picker-group heading=\${group.label}>
                  \${group.items.map(item => html\`
                      <clabs-style-picker-option
                        value=\${item.value}
                        label=\${item.label}
                        ?selected=\${item.label === 'Bangalore'}
                        @clabs-style-picker-option-select=\${ev => changePictogram(ev)}>
                        \${renderCarbonPictogram({
    ...item.pictogram,
    attrs: {
      ...item.pictogram.attrs,
      width: '3rem',
      height: '3rem',
      'aria-label': item.label
    }
  })}
                      </clabs-style-picker-option>
                    \`)}
                </clabs-style-picker-group> \`)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(TrashCan16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=\${BUTTON_KIND.GHOST}>
          \${iconLoader(OverflowMenuVertical16, {
    slot: 'icon'
  })}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div id="inline-tile-pictogram">
            \${renderCarbonPictogram({
    ...Bangalore,
    attrs: {
      ...Bangalore.attrs,
      'aria-label': Bangalore.name
    }
  })}
          </div>
          <br />
          <h6>Primary text</h6>
          <div class="inline-pictogram-secondary-text">
            Secondary text or description
          </div>
          <br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  \`
}`,...p.parameters?.docs?.source}}};const Le=["Color","Icon","Pictogram"];export{r as Color,c as Icon,p as Pictogram,Le as __namedExportsOrder,ve as default};
