import{b as i,i as _,D as $}from"./iframe-DrdSKFYp.js";import{_ as k}from"./search-skeleton-DUH90iQ5.js";import{_ as u}from"./16-BOkopndP.js";import{_ as h}from"./16-DOn1njS0.js";import{i as s}from"./icon-loader-DgW2sYiw.js";import"./icon-button-BTPDyXVd.js";import{a as O,S as v,B as o,i as c,c as S,p as T,r as y,A as m}from"./_story.defs-CvFI6lDm.js";import"./link-CAG3Pc7H.js";import{s as B}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./decorate-CpR45XrY.js";import"./property-BpRL0vj2.js";import"./search-OINaU92U.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-3vDFaHt3.js";import"./if-defined-DqzaceeI.js";import"./class-map-D8UcV3RY.js";import"./directive-jorct-Oe.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./index-D5DxN3b0.js";import"./unsafe-html-C5Bi22ng.js";import"./button-GxoLRxPw.js";import"./definition-tooltip-HBooMUkE.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-Cfmu8xzI.js";import"./button-skeleton-DVX11DIV.js";import"./16-Bjd1Ud1c.js";import"./16-BpKA4nzT.js";import"./16-D0aIqdwb.js";import"./16-0nG14jWc.js";import"./radio-group-manager-BQxoLa7_.js";import"./consume-HDN0FlyS.js";import"./16-z4EPQvwm.js";import"./operational-tag-BHwktw1K.js";import"./16-DSflTaDq.js";import"./v4-Dnyct6Ft.js";const{stablePrefix:N,prefix:E}=B,Se={title:"Components/Style Picker/Disclosed",component:"clabs-style-picker",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},f=_`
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
`,C=()=>{const e=document.querySelector(`${N}-style-picker`),n=document.querySelector("#trigger");e?.toggleAttribute("open"),n.setAttribute("aria-expanded",!!e?.hasAttribute("open"))},L=()=>{document.querySelector("#trigger").setAttribute("aria-expanded","false")},I=e=>{const n=e.detail.value,t=document.querySelector(`${E}-tile`);t.style.borderColor=`${n}`},P=e=>{const n=e.detail.value,t=document.getElementById("inline-tile-icon"),l=c.find(d=>d.value===n).renderIcon,a=document.createElement("div");$(l,a),t.innerHTML="",t.appendChild(a.firstElementChild)},A=e=>{const n=e.detail.value,l=T.flatMap(b=>b.items)?.find(b=>b.value===n)?.pictogram,a=document.getElementById("inline-tile-pictogram"),d=y({...l,attrs:{...l.attrs,"aria-label":n}}),g=document.createElement("div");$(d,g),a.innerHTML="",a.appendChild(g.firstElementChild)},x={open:{control:"radio",description:"true if the modal is open"},heading:{control:"text",description:"style picker heading."},align:{control:"select",options:[...O],description:"Specify how the popover should align with the trigger element"},kind:{description:"There are three different variants `'single' | 'flat' | 'disclosed'` ",control:"disabled"},enableSearch:{control:"boolean",description:"Enable search option"},searchCloseButtonLabel:{control:"text"},emptyStateTitle:{control:"text"},emptyStateSubtitle:{control:"text"},searchInputPlaceholder:{control:"text"},searchLabel:{control:"text"}},r={args:{heading:"Customize",open:!0,align:v.LEFT_TOP,kind:"disclosed",enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:x,render:e=>i`
    <style>
      ${f}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=${e.align}
          ?open=${e.open}
          heading=${e.heading}
          kind=${e.kind}
          ?loading=${e.isLoading}
          ?enable-search=${e.enableSearch}
          search-close-button-label=${e.searchCloseButtonLabel}
          empty-state-title=${e.emptyStateTitle}
          empty-state-subtitle=${e.emptyStateSubtitle}
          search-label=${e.searchLabel}
          @clabs-style-picker-close=${L}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=${o.GHOST}
            @click=${C}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${s(u,{slot:"icon"})}
            <span slot="tooltip-content">Color palette</span>
          </cds-icon-button>
          <clabs-style-picker-sections>
            <clabs-style-picker-section heading="Icons">
              ${c.map(n=>i`
                  <clabs-style-picker-option
                    value=${n.value}
                    label=${n.label}
                    ?selected=${n.value==="apple"}
                    @clabs-style-picker-option-select=${t=>P(t)}>
                    <clabs-style-picker-icon>
                      ${n.renderIcon}
                    </clabs-style-picker-icon>
                  </clabs-style-picker-option>
                `)}
            </clabs-style-picker-section>
            <clabs-style-picker-section heading="Colors">
              ${S.map(n=>i`<clabs-style-picker-group heading=${n.label}>
                    ${n.items.map(t=>i`
                        <clabs-style-picker-option
                          value=${t.color}
                          label=${t.label}
                          ?selected=${t.label==="Blue 60"}
                          @clabs-style-picker-option-select=${l=>I(l)}>
                          <clabs-style-picker-color
                            color=${t.color}
                            label=${t.label}></clabs-style-picker-color>
                        </clabs-style-picker-option>
                      `)}
                  </clabs-style-picker-group> `)}
            </clabs-style-picker-section>
          </clabs-style-picker-sections>
        </clabs-style-picker>
        <cds-icon-button kind=${o.GHOST}>
          ${s(k,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${o.GHOST}>
          ${s(h,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div class="inline-tile-header">
            <span id="inline-tile-icon">${c[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  `},p={args:{heading:"Customize",open:!0,align:v.LEFT_TOP,kind:"disclosed",enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:x,render:e=>i`
    <style>
      ${f}
    </style>
    <div class="style-picker-story-container">
      <cds-layer class="toolbar-layer">
        <clabs-style-picker
          id="style-picker"
          align=${e.align}
          ?open=${e.open}
          heading=${e.heading}
          kind=${e.kind}
          ?loading=${e.isLoading}
          ?enable-search=${e.enableSearch}
          search-close-button-label=${e.searchCloseButtonLabel}
          empty-state-title=${e.emptyStateTitle}
          empty-state-subtitle=${e.emptyStateSubtitle}
          search-label=${e.searchLabel}
          @clabs-style-picker-close=${L}>
          <cds-icon-button
            id="trigger"
            slot="trigger"
            kind=${o.GHOST}
            @click="${C}"
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${s(u,{slot:"icon"})}
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-sections>
            <clabs-style-picker-section heading="Icons">
              ${c.map(n=>i`
                  <clabs-style-picker-option
                    value=${n.value}
                    label=${n.label}
                    ?selected=${n.value==="apple"}
                    @clabs-style-picker-option-select=${t=>P(t)}>
                    <clabs-style-picker-icon>
                      ${n.renderIcon}
                    </clabs-style-picker-icon>
                  </clabs-style-picker-option>
                `)}
            </clabs-style-picker-section>
            <clabs-style-picker-section heading="Colors">
              ${S.map(n=>i`<clabs-style-picker-group heading=${n.label}>
                    ${n.items.map(t=>i`
                        <clabs-style-picker-option
                          value=${t.color}
                          label=${t.label}
                          ?selected=${t.label==="Blue 60"}
                          @clabs-style-picker-option-select=${l=>I(l)}>
                          <clabs-style-picker-color
                            color=${t.color}
                            label=${t.label}></clabs-style-picker-color>
                        </clabs-style-picker-option>
                      `)}
                  </clabs-style-picker-group> `)}
            </clabs-style-picker-section>
            <clabs-style-picker-section heading="Pictograms" size="lg">
              ${T.map(n=>i`<clabs-style-picker-group heading=${n.label}>
                    ${n.items.map(t=>i`
                        <clabs-style-picker-option
                          value=${t.value}
                          label=${t.label}
                          ?selected=${t.label==="Amsterdam"}
                          @clabs-style-picker-option-select=${l=>A(l)}>
                          ${y({...t.pictogram,attrs:{...t.pictogram.attrs,width:"3rem",height:"3rem","aria-label":t.label}})}
                        </clabs-style-picker-option>
                      `)}
                  </clabs-style-picker-group> `)}
            </clabs-style-picker-section>
          </clabs-style-picker-sections>
        </clabs-style-picker>
        <cds-icon-button kind=${o.GHOST}>
          ${s(k,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${o.GHOST}>
          ${s(h,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div id="inline-tile-pictogram">
            ${y({...m,attrs:{...m.attrs,"aria-label":m.name}})}
          </div>
          <br />
          <div class="inline-tile-header">
            <span id="inline-tile-icon">${c[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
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
    heading: 'Customize',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    kind: 'disclosed',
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
          kind=\${args.kind}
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
          <clabs-style-picker-sections>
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
          </clabs-style-picker-sections>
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
}`,...r.parameters?.docs?.source}}};p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    heading: 'Customize',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    kind: 'disclosed',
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
          kind=\${args.kind}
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
            @click="\${toggleButton}"
            aria-expanded="\${args.open}"
            aria-controls="style-picker">
            \${iconLoader(ColorPalette16, {
    slot: 'icon'
  })}
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-sections>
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
            <clabs-style-picker-section heading="Pictograms" size="lg">
              \${pictograms.map(group => html\`<clabs-style-picker-group heading=\${group.label}>
                    \${group.items.map(item => html\`
                        <clabs-style-picker-option
                          value=\${item.value}
                          label=\${item.label}
                          ?selected=\${item.label === 'Amsterdam'}
                          @clabs-style-picker-option-select=\${ev => changePictogram(ev, true)}>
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
          </clabs-style-picker-sections>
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
    ...AmsterdamWindmill,
    attrs: {
      ...AmsterdamWindmill.attrs,
      'aria-label': AmsterdamWindmill.name
    }
  })}
          </div>
          <br />
          <div class="inline-tile-header">
            <span id="inline-tile-icon">\${icons[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
          <div class="inline-pictogram-secondary-text">
            Secondary text or description
          </div>
          <br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  \`
}`,...p.parameters?.docs?.source}}};const Te=["ColorAndIcon","IconColorPictogram"];export{r as ColorAndIcon,p as IconColorPictogram,Te as __namedExportsOrder,Se as default};
