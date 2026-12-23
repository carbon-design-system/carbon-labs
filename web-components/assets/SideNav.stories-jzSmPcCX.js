import{C as o,T as t}from"./CommonHeader-D42TxQc-.js";import{b as s}from"./iframe-BGoPs5UD.js";import"./property-Cj1r6fk7.js";import"./state-BSO-ZOkB.js";import"./icon-loader-CR4iwPRm.js";import"./index-DD71omwN.js";import"./directive-jorct-Oe.js";import"./unsafe-html-DCngccIA.js";import"./button-skeleton-CFNe1ITd.js";import"./16-BpKA4nzT.js";import"./16-C2f9e6nj.js";import"./16-BOkopndP.js";import"./16-DvgjsF02.js";import"./16-Dmu1QWqc.js";import"./16-Cr2pWCY7.js";import"./index-DbL2OSfK.js";import"./class-map-CxjRk31W.js";import"./if-defined-DThG3Xt6.js";import"./query-BYlH-2gt.js";import"./16-D0aIqdwb.js";import"./16-D5maUdCH.js";import"./16-aE1DZ_SZ.js";import"./floating-ui.dom-BdWhvGDE.js";import"./constant-ChC65Mn4.js";import"./settings-D3xmXH_j.js";import"./async-directive-C8vQrcka.js";import"./16-B4-6OwK9.js";import"./preload-helper-PPVm8Dsz.js";const r={brand:{company:"IBM",product:"SaaS Console"},profile:{imageUrl:"",email:"user@test.com",displayName:"Sample User"},enableLogs:!0,managementConsole:{href:"https://www.ibm.com",text:"IBM SaaS Console",newTab:!0,newTabIcon:!0},mainSectionItems:[{label:"Instance name",text:"APIC-MB-DEV"},{label:"Region",text:"us-east-1 (N Virginia)"},{label:"Instance owner",text:"user@ibm.com"}],profileFooterLinks:[{text:"Log out",href:"/logout",carbonIcon:"Logout",arialLabel:"Logout",newTab:!1,newTabIcon:!1}],assistMeConfigs:{productId:"a22453643cdb9e22397c6eab9e9da97d"},trialConfigs:{trialCount:30,warning:!1,trialLabel:"Trial days left",description:`Your trial ends on ${Date.now().toLocaleString("default")}`,links:[{type:t.contact,label:"Invite team member",href:"#"},{type:t.invite,label:"Contact sales",href:"https://www.ibm.com"}],actionText:"Buy",actionLink:"#"},switcherConfigs:[{floatLeft:!0,items:[{label:"Designer",href:"#",carbonIcon:"Checkmark",id:"",text:""},{label:"Dashboard",href:"#",carbonIcon:"Checkmark",id:"",text:""}]}]},n={isCollapsible:!1,buttonLabel:"Open menu",sidebarLabel:"Side navigation",links:[{href:"#",label:"Link 1",iconName:"Settings",isActive:!0,sideNavMenuItems:[]},{href:"#",label:"Link 2",iconName:"Launch",sideNavMenuItems:[]},{href:"#",label:"Link 3",iconName:"Launch",sideNavMenuItems:[]}],isRail:!1,isChildOfHeader:!1},l={isCollapsible:!0,autoCollapseOnLeave:!0,buttonLabel:"Open menu",sidebarLabel:"Side navigation",isRail:!1,links:[],isChildOfHeader:!1,groups:[{links:[{href:"#",label:"Home",iconName:"Home",isActive:!0,sideNavMenuItems:[]},{href:"#",label:"Access management",iconName:"User",isActive:!1,sideNavMenuItems:[]}]},{links:[{label:"APIs",iconName:"Api",isSideNavMenuItems:!0,sideNavMenuItems:[{href:"#",label:"API Connect",isActive:!1}],href:""},{label:"App Integration",iconName:"FlowConnection",isSideNavMenuItems:!0,sideNavMenuItems:[{href:"#",label:"webMethods Integration",isActive:!1},{href:"#",label:"App Connect",isActive:!1}],href:""},{href:"#",label:"Event endpoint management",iconName:"IbmEventAutomation",sideNavMenuItems:[]}]},{links:[{href:"#",label:"Metering",iconName:"Meter",sideNavMenuItems:[]},{href:"#",label:"End-to-end monitoring",iconName:"Analytics",sideNavMenuItems:[]}]}]},m={theme:"g10",isExpandable:!0,isCollapsible:!0,autoCollapseOnLeave:!0,sideNav:{isRail:!0,isPersistent:!0,isChildOfHeader:!0},links:[{label:"Subscriptions",iconName:"Launch",href:"",sideNavMenuItems:[]},{iconName:"Settings",label:"Account settings",isSideNavMenuItems:!0,href:"",sideNavMenuItems:[{label:"Details",isActive:!1,href:""},{label:"Access management",iconName:"UserMultiple",isActive:!1,href:""}]}],buttonLabel:"",sidebarLabel:"",isRail:!1,isChildOfHeader:!1},W={title:"Components/Global Header/Subcomponents/Side Nav",tags:["autodocs"],render:()=>new o,args:{}},e={render:()=>s`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="${{...r,sideNav:n}}"></common-header>
        </div>
    `},a={render:()=>s`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="${{...r,sideNav:l}}"></common-header>
        </div>
    `},i={render:()=>s`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="${{...r,sideNavPropsV2:m}}"></common-header>
        </div>
    `};e.parameters={...e.parameters,docs:{...e.parameters?.docs,source:{originalSource:`{
  render: () => html\`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="\${{
    ...headerProps,
    sideNav: sideNavBasic
  }}"></common-header>
        </div>
    \`
}`,...e.parameters?.docs?.source}}};a.parameters={...a.parameters,docs:{...a.parameters?.docs,source:{originalSource:`{
  render: () => html\`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="\${{
    ...headerProps,
    sideNav: sideNavGroups
  }}"></common-header>
        </div>
    \`
}`,...a.parameters?.docs?.source}}};i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  render: () => html\`
        <div role="main">
            <clabs-global-header-apaas
                .headerProps="\${{
    ...headerProps,
    sideNavPropsV2: sideNavWithV2
  }}"></common-header>
        </div>
    \`
}`,...i.parameters?.docs?.source}}};const D=["SideNavBasic","SideNavWithGroups","SideNavWithPropsV2"];export{e as SideNavBasic,a as SideNavWithGroups,i as SideNavWithPropsV2,D as __namedExportsOrder,W as default};
