import{b as l,i as I,D as $}from"./iframe-CaeWdkjg.js";import{_ as h}from"./search-skeleton-R2nIl4zW.js";import{_ as u}from"./16-BOkopndP.js";import{_ as k}from"./16-DOn1njS0.js";import{i as o}from"./icon-loader-DToouwCW.js";import"./icon-button-lFG_TWo7.js";import{a as _,S,B as i,i as m,c as T,p as v,r as y,A as b}from"./_story.defs-J2IvuhNW.js";import"./link-LNtLVnYT.js";import{s as O}from"./settings-D3xmXH_j.js";import"./preload-helper-PPVm8Dsz.js";import"./decorate-CpR45XrY.js";import"./property-C1eMfKue.js";import"./search-Bfgf9avI.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./collection-helpers-CZMNkt7h.js";import"./if-non-empty-b2_pzYb-.js";import"./if-defined-6F1txSag.js";import"./class-map-C7ctsU8h.js";import"./directive-jorct-Oe.js";import"./16-D5maUdCH.js";import"./16-B4-6OwK9.js";import"./index-5ye9LRw6.js";import"./unsafe-html-Cxs7-7yo.js";import"./button-1KmlpRoF.js";import"./definition-tooltip-0VYFb7hU.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-DFSvYV_T.js";import"./button-skeleton-vRIb_0Ed.js";import"./16-Bjd1Ud1c.js";import"./16-BpKA4nzT.js";import"./16-D0aIqdwb.js";import"./16-0nG14jWc.js";import"./radio-group-manager-BQxoLa7_.js";import"./consume-HDN0FlyS.js";import"./16-z4EPQvwm.js";import"./operational-tag-C-raWqEI.js";import"./16-DSflTaDq.js";import"./v4-Dnyct6Ft.js";const{stablePrefix:N,prefix:E}=O,Te={title:"Components/Style Picker/Flat",component:"clabs-style-picker",parameters:{docs:{description:{component:"More on how to set up stories at: https://storybook.js.org/docs/web-components/writing-stories/introduction"}}}},f=I`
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
    border-inline-start: 0.25rem solid #fddc69;
  }

  .inline-tile-header {
    display: flex;
    align-items: start;
    gap: 0.25rem;
  }

  .inline-pictogram-secondary-text {
    margin-top: 0.5rem;
  }
`,C=()=>{const e=document.querySelector(`${N}-style-picker`),t=document.querySelector("#trigger");e?.toggleAttribute("open"),t.setAttribute("aria-expanded",!!e?.hasAttribute("open"))},L=()=>{document.querySelector("#trigger").setAttribute("aria-expanded","false")},P=e=>{const t=e.detail.value,n=document.querySelector(`${E}-tile`);n.style.borderColor=`${t}`},B=e=>{const t=e.detail.value,n=m.find(p=>p.value===t).renderIcon,s=document.getElementById("inline-tile-icon"),a=document.createElement("div");$(n,a),s.innerHTML="",s.appendChild(a.firstElementChild)},A=e=>{const t=e.detail.value,s=v.flatMap(d=>d.items)?.find(d=>d.value===t)?.pictogram,a=document.getElementById("inline-tile-pictogram"),p=y({...s,attrs:{...s.attrs,"aria-label":t}}),g=document.createElement("div");$(p,g),a.innerHTML="",a.appendChild(g.firstElementChild)},x={open:{control:"radio",description:"true if the modal is open"},heading:{control:"text",description:"style picker heading."},align:{control:"select",options:[..._],description:"Specify how the popover should align with the trigger element"},kind:{description:"There are three different variants `'single' | 'flat' | 'disclosed'` ",control:"disabled"},enableSearch:{control:"boolean",description:"Enable search option"},searchCloseButtonLabel:{control:"text"},emptyStateTitle:{control:"text"},emptyStateSubtitle:{control:"text"},searchInputPlaceholder:{control:"text"},searchLabel:{control:"text"}},r={args:{heading:"Choose color and icon",open:!0,align:S.LEFT_TOP,kind:"flat",enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:x,render:e=>l`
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
            kind=${i.GHOST}
            @click=${C}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${o(u,{slot:"icon"})}
            <span slot="tooltip-content">Color palette</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Colors">
            ${T[0].items.map(t=>l`
                <clabs-style-picker-option
                  value=${t.color}
                  label=${t.label}
                  ?selected=${t.label==="Yellow 20"}
                  @clabs-style-picker-option-select=${n=>P(n)}>
                  <clabs-style-picker-color
                    color=${t.color}
                    label=${t.label}></clabs-style-picker-color>
                </clabs-style-picker-option>
              `)}
          </clabs-style-picker-section>
          <clabs-style-picker-section heading="Icons">
            ${m.map(t=>l`
                <clabs-style-picker-option
                  value=${t.value}
                  label=${t.label}
                  ?selected=${t.value==="apple"}
                  @clabs-style-picker-option-select=${n=>B(n)}>
                  <clabs-style-picker-icon>
                    ${t.renderIcon}
                  </clabs-style-picker-icon>
                </clabs-style-picker-option>
              `)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=${i.GHOST}>
          ${o(h,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${i.GHOST}>
          ${o(k,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div class="inline-tile-header">
            <span id="inline-tile-icon">${m[0].renderIcon}</span>
            <h6>Primary text</h6>
          </div>
          <br />
          <small>Secondary text or description</small>
          <br /><br />
          <cds-link href="#">Link</cds-link>
        </cds-tile>
      </div>
    </div>
  `},c={args:{heading:"Customize",open:!0,align:S.LEFT_TOP,kind:"flat",enableSearch:!0,searchCloseButtonLabel:"Clear search input",emptyStateTitle:"No results found",emptyStateSubtitle:"Try a different search",searchLabel:"Search"},argTypes:x,render:e=>l`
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
            kind=${i.GHOST}
            @click=${C}
            aria-expanded="${e.open}"
            aria-controls="style-picker">
            ${o(u,{slot:"icon"})}
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Colors">
            ${T[0].items.map(t=>l`
                <clabs-style-picker-option
                  value=${t.color}
                  label=${t.label}
                  ?selected=${t.label==="Yellow 20"}
                  @clabs-style-picker-option-select=${n=>P(n)}>
                  <clabs-style-picker-color
                    color=${t.color}
                    label=${t.label}></clabs-style-picker-color>
                </clabs-style-picker-option>
              `)}
          </clabs-style-picker-section>
          <clabs-style-picker-section heading="Pictograms" size="lg">
            ${v[0].items.map(t=>l`
                <clabs-style-picker-option
                  value=${t.value}
                  label=${t.label}
                  ?selected=${t.label==="Amsterdam"}
                  @clabs-style-picker-option-select=${n=>A(n)}>
                  ${y({...t.pictogram,attrs:{...t.pictogram.attrs,width:"3rem",height:"3rem","aria-label":t.label}})}
                </clabs-style-picker-option>
              `)}
          </clabs-style-picker-section>
        </clabs-style-picker>
        <cds-icon-button kind=${i.GHOST}>
          ${o(h,{slot:"icon"})}
          <span slot="tooltip-content">Delete</span>
        </cds-icon-button>
        <cds-icon-button kind=${i.GHOST}>
          ${o(k,{slot:"icon"})}
          <span slot="tooltip-content">More</span>
        </cds-icon-button>
      </cds-layer>
      <div class="inline-tile-holder">
        <cds-tile class="inline-tile">
          <div id="inline-tile-pictogram">
            ${y({...b,attrs:{...b.attrs,"aria-label":b.name}})}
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
    heading: 'Choose color and icon',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    kind: 'flat',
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
          <clabs-style-picker-section heading="Colors">
            \${colors[0].items.map(item => html\`
                <clabs-style-picker-option
                  value=\${item.color}
                  label=\${item.label}
                  ?selected=\${item.label === 'Yellow 20'}
                  @clabs-style-picker-option-select=\${ev => changeColor(ev)}>
                  <clabs-style-picker-color
                    color=\${item.color}
                    label=\${item.label}></clabs-style-picker-color>
                </clabs-style-picker-option>
              \`)}
          </clabs-style-picker-section>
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
}`,...r.parameters?.docs?.source}}};c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    heading: 'Customize',
    open: true,
    align: STYLE_PICKER_ALIGNMENT.LEFT_TOP,
    kind: 'flat',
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
            <span slot="tooltip-content">Pictogram list</span>
          </cds-icon-button>
          <clabs-style-picker-section heading="Colors">
            \${colors[0].items.map(item => html\`
                <clabs-style-picker-option
                  value=\${item.color}
                  label=\${item.label}
                  ?selected=\${item.label === 'Yellow 20'}
                  @clabs-style-picker-option-select=\${ev => changeColor(ev)}>
                  <clabs-style-picker-color
                    color=\${item.color}
                    label=\${item.label}></clabs-style-picker-color>
                </clabs-style-picker-option>
              \`)}
          </clabs-style-picker-section>
          <clabs-style-picker-section heading="Pictograms" size="lg">
            \${pictograms[0].items.map(item => html\`
                <clabs-style-picker-option
                  value=\${item.value}
                  label=\${item.label}
                  ?selected=\${item.label === 'Amsterdam'}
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
    ...AmsterdamWindmill,
    attrs: {
      ...AmsterdamWindmill.attrs,
      'aria-label': AmsterdamWindmill.name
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
}`,...c.parameters?.docs?.source}}};const ve=["ColorAndIcon","ColorAndPictogram"];export{r as ColorAndIcon,c as ColorAndPictogram,ve as __namedExportsOrder,Te as default};
