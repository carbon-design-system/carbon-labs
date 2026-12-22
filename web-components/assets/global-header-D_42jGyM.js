import{j as e,M as s}from"./blocks-5YiWNYnh.js";import{useMDXComponents as o}from"./index-wlwzuqjS.js";import t from"./global-header.stories-6p_qtKHK.js";import"./preload-helper-PPVm8Dsz.js";import"./iframe-DrdSKFYp.js";import"./property-BpRL0vj2.js";import"./CommonHeader-YkL11Kks.js";import"./state-Cfmu8xzI.js";import"./icon-loader-e50qyKRf.js";import"./index-D5DxN3b0.js";import"./directive-jorct-Oe.js";import"./unsafe-html-C5Bi22ng.js";import"./button-skeleton-n2N-9eZD.js";import"./16-BpKA4nzT.js";import"./16-C2f9e6nj.js";import"./16-BOkopndP.js";import"./16-DvgjsF02.js";import"./16-Dmu1QWqc.js";import"./16-Cr2pWCY7.js";import"./index-DbL2OSfK.js";import"./class-map-D8UcV3RY.js";import"./if-defined-DqzaceeI.js";import"./query-BYlH-2gt.js";import"./16-D0aIqdwb.js";import"./16-D5maUdCH.js";import"./16-aE1DZ_SZ.js";import"./floating-ui.dom-BdWhvGDE.js";import"./constant-ChC65Mn4.js";import"./settings-D3xmXH_j.js";import"./async-directive-CKrAtKuQ.js";import"./16-B4-6OwK9.js";import"./HybridIpaasHeader-C2wNo8Le.js";import"./LogoutHeader-BmYb9I3V.js";import"./LogoutTile-ChiFQrtd.js";import"./16-Bjd1Ud1c.js";import"./16-0nG14jWc.js";function a(n){const r={a:"a",code:"code",h1:"h1",h2:"h2",h3:"h3",li:"li",p:"p",pre:"pre",strong:"strong",ul:"ul",...o(),...n.components};return e.jsxs(e.Fragment,{children:[e.jsx(s,{of:t}),`
`,e.jsx(r.h1,{id:"global-header",children:"Global Header"}),`
`,e.jsxs(r.ul,{children:[`
`,e.jsxs(r.li,{children:[e.jsx(r.strong,{children:"Initiative owner(s):"})," Matt Chapman"]}),`
`,e.jsxs(r.li,{children:[e.jsx(r.strong,{children:"Status:"})," Draft"]}),`
`,e.jsxs(r.li,{children:[e.jsx(r.strong,{children:"Target library:"})," TBD"]}),`
`,e.jsxs(r.li,{children:[e.jsx(r.strong,{children:"Target library maintainer(s) / PR Reviewer(s):"})," Matt Chapman, Sarah Hewitt, Allan Hurworth, Rory Mullan"]}),`
`,e.jsxs(r.li,{children:[e.jsx(r.strong,{children:"Support channel:"})," ",e.jsx(r.code,{children:"#carbon-labs"})]}),`
`]}),`
`,e.jsx(r.h2,{id:"overview",children:"Overview"}),`
`,e.jsxs(r.p,{children:["This component is an implementation of the Carbon ",e.jsx(r.a,{href:"https://carbondesignsystem.com/patterns/global-header/",rel:"nofollow",children:"Global header"})," pattern."]}),`
`,e.jsxs(r.p,{children:["It uses the Carbon ",e.jsx(r.a,{href:"https://carbondesignsystem.com/components/UI-shell-header/usage/",rel:"nofollow",children:"UI Shell"})," component."]}),`
`,e.jsx(r.h2,{id:"getting-started",children:"Getting started"}),`
`,e.jsx(r.p,{children:"Here's a quick example to get you started."}),`
`,e.jsx(r.h3,{id:"js-via-import",children:"JS (via import)"}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-javascript",children:`import '@carbon-labs/wc-global-header';
`})}),`
`,e.jsx(r.h3,{id:"css",children:"CSS"}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-css",children:`@import '@carbon-labs/wc-global-header/styles.css';
`})}),`
`,e.jsx(r.h3,{id:"html",children:"HTML"}),`
`,e.jsxs(r.p,{children:["For the base global header component ",e.jsx(r.code,{children:"clabs-global-header-apaas"})," you first define your header properties in an object, for example:"]}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-js",children:`const headerProps = {
    brand: {
    company: 'IBM',
    product: 'Platform'
  },
  noAuthHeaderLinks: [
    {
      href: '/login',
      text: 'Log in',
      carbonIcon: 'Login',
      arialLabel: 'Log in'
    }
  ]
}
`})}),`
`,e.jsx(r.p,{children:"This is then passed to the custom element, like this if using the Lit framework:"}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-html",children:'html`<clabs-global-header-apaas .headerProps="${headerProps}"></clabs-global-header-apaas>`\n'})}),`
`,e.jsx(r.p,{children:"Or like this from an Angular app:"}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-html",children:`<clabs-global-header-apaas [headerProps]="headerProps"></clabs-global-header-apaas>
`})}),`
`,e.jsxs(r.p,{children:["There is also a higher level component called ",e.jsx(r.code,{children:"clabs-global-header-hybrid-ipaas"}),` which wraps the base component. It makes a
backend call to a route called `,e.jsx(r.code,{children:"/hybrid-ipaas/v1/header/options"})," and uses the response from that as the ",e.jsx(r.code,{children:"headerProps"}),` into the
base component. For example:`]}),`
`,e.jsx(r.pre,{children:e.jsx(r.code,{className:"language-html",children:`<clabs-global-header-hybrid-ipaas productName="My Product" productKey="productkey"></clabs-global-header-hybrid-ipaas>
`})}),`
`,e.jsxs(r.p,{children:["As above the wrapper component supports some properties like ",e.jsx(r.code,{children:"productName"}),` so that a basic form of the header can be rendered until the
backend options call returns. Also note that the wrapper component loads the CSS itself, so it does not need to be imported separately.`]})]})}function q(n={}){const{wrapper:r}={...o(),...n.components};return r?e.jsx(r,{...n,children:e.jsx(a,{...n})}):a(n)}export{q as default};
