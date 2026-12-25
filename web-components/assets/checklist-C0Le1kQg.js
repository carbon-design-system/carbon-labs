import{j as e,M as l,a as n,A as r}from"./blocks-CPJsDLIH.js";import{useMDXComponents as c}from"./index-BbiwofWk.js";import{c as o,a}from"./storybook-cdn-CgJvVEy4.js";import h from"./checklist.stories-aGWoVK2E.js";import"./preload-helper-PPVm8Dsz.js";import"./iframe-DaU3eNoC.js";import"./property-DSKA9Ef1.js";import"./class-map-CXv_M3zs.js";import"./directive-jorct-Oe.js";import"./16-Dyj2XzAp.js";import"./icon-loader-DFyfK_0-.js";import"./index-6f004HjO.js";import"./unsafe-html-DdffmvgM.js";import"./icon-button-BI6zmqVL.js";import"./decorate-CpR45XrY.js";import"./button-uuchUaeQ.js";import"./focus-WUFgLhGE.js";import"./host-listener-DN1-XIwx.js";import"./if-defined-CungHBqn.js";import"./definition-tooltip-BIpEGCUG.js";import"./floating-ui.dom-BdWhvGDE.js";import"./query-BYlH-2gt.js";import"./state-CFs0Sa9w.js";import"./button-skeleton-DCtNjscS.js";import"./link-B12gZdwz.js";import"./settings-D3xmXH_j.js";import"./16-D3CzXAJU.js";import"./16-9vf3W2fl.js";const d="0.1.0",m={version:d};function i(t){const s={a:"a",blockquote:"blockquote",code:"code",h1:"h1",h2:"h2",h3:"h3",img:"img",li:"li",p:"p",pre:"pre",strong:"strong",ul:"ul",...c(),...t.components};return e.jsxs(e.Fragment,{children:[e.jsx(l,{of:h}),`
`,e.jsx(s.h1,{id:"checklist",children:"Checklist"}),`
`,e.jsxs(s.ul,{children:[`
`,e.jsxs(s.li,{children:[e.jsx(s.strong,{children:"Initiative owner(s):"})," Carbon for IBM Products"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.strong,{children:"Status:"})," Draft"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.strong,{children:"Target library:"})," TBD"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.strong,{children:"Target library maintainer(s) / PR Reviewer(s):"})," N/A"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.strong,{children:"Support channel:"})," ",e.jsx(s.code,{children:"#carbon-labs"})]}),`
`]}),`
`,e.jsxs(s.blockquote,{children:[`
`,e.jsxs(s.p,{children:[`💡 Check our
`,e.jsx(s.a,{href:"https://stackblitz.com/github/carbon-design-system/carbon-labs/tree/main/examples/web-components/checklist",rel:"nofollow",children:"Stackblitz"}),`
example implementation.`]}),`
`]}),`
`,e.jsx(s.p,{children:e.jsx(s.a,{href:"https://stackblitz.com/github/carbon-design-system/carbon-labs/tree/main/examples/web-components/checklist",rel:"nofollow",children:e.jsx(s.img,{src:"https://developer.stackblitz.com/img/open_in_stackblitz.svg",alt:"Edit carbon-labs"})})}),`
`,e.jsx(s.h2,{id:"overview",children:"Overview"}),`
`,e.jsx(s.p,{children:`The Checklist tracks a user's progress much like Your Learning or WalkMe. Each
item in the list can be clickable, and each item has an icon that defines the
item's state as "not started", "in progress", "completed", "error", or
"disabled".`}),`
`,e.jsx(s.p,{children:"The component family is:"}),`
`,e.jsxs(s.ul,{children:[`
`,e.jsxs(s.li,{children:[e.jsx(s.code,{children:"<clabs-checklist>"})," — the root container with header, body and footer"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.code,{children:"<clabs-checklist-group>"})," — a labelled section inside the body"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.code,{children:"<clabs-checklist-item>"})," — a single task row, optionally clickable"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.code,{children:"<clabs-checklist-icon>"}),` — the status icon (used internally by
`,e.jsx(s.code,{children:"clabs-checklist-item"}),")"]}),`
`,e.jsxs(s.li,{children:[e.jsx(s.code,{children:"<clabs-checklist-chart>"}),` — the donut-chart progress indicator (used
internally by `,e.jsx(s.code,{children:"clabs-checklist"}),")"]}),`
`]}),`
`,e.jsx(s.h2,{id:"getting-started",children:"Getting started"}),`
`,e.jsx(s.h3,{id:"js-via-import",children:"JS (via import)"}),`
`,e.jsx(s.pre,{children:e.jsx(s.code,{className:"language-javascript",children:`import '@carbon-labs/wc-checklist/es/index.js';
`})}),`
`,e.jsx(n,{children:`${o({components:["checklist"]},m)}`}),`
`,e.jsx(n,{children:`${a()}`}),`
`,e.jsx(s.h3,{id:"html",children:"HTML"}),`
`,e.jsx(s.pre,{children:e.jsx(s.code,{className:"language-html",children:`<clabs-checklist
  title="Get started checklist"
  chart-value="0.33"
  chart-label="33% complete"
  view-all-label="View all (10)"
  toggle-label="Toggle"
  toggle-aria-label="Checklist toggle"
  open>
  <clabs-checklist-group title="Section label">
    <clabs-checklist-item
      label="Task name"
      status="completed"></clabs-checklist-item>
    <clabs-checklist-item
      label="Task name"
      status="in progress"
      clickable></clabs-checklist-item>
    <clabs-checklist-item
      label="Task name"
      status="not started"></clabs-checklist-item>
  </clabs-checklist-group>
</clabs-checklist>
`})}),`
`,e.jsxs(s.h3,{id:"clabs-checklist-attributes-and-properties",children:[e.jsx(s.code,{children:"<clabs-checklist>"})," attributes and properties"]}),`
`,e.jsx(r,{of:"clabs-checklist"})]})}function I(t={}){const{wrapper:s}={...c(),...t.components};return s?e.jsx(s,{...t,children:e.jsx(i,{...t})}):i(t)}export{I as default};
