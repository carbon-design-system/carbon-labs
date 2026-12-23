import{_ as h,c as g}from"./decorate-CpR45XrY.js";import{a as m,b as _}from"./button-CG22cbjb.js";import{c as E,b as u}from"./iframe-Bn0K1qRF.js";import{n as v}from"./property-9QPqq5L3.js";import{e as C}from"./class-map-DCGX0wl1.js";import{o}from"./if-defined-DAJpkFv7.js";var r;let f=(r=class extends E{render(){return u`<slot></slot>`}connectedCallback(){super.connectedCallback(),this.setAttribute("role","list")}},r.styles=m,r);f=h([g("cds-button-set-base")],f);var w=f,c;let p=(c=class extends w{constructor(...t){super(...t),this.stacked=!1,this._hideSiblingMargin=()=>{const a=this.shadowRoot?.querySelector("slot");if(!a)return;const e=a.assignedElements().filter(n=>n.tagName.toLowerCase()==="cds-button"),s=e.findIndex(n=>n.matches(":focus-within"));e.forEach((n,l)=>{const b=s>=0&&(l===s||l===s+1);n.toggleAttribute("hide-margin",b)})}}_handleSlotChange(t){t.target.assignedNodes().filter(e=>e.matches!==void 0?e.matches(this.constructor.selectorItem):!1).forEach((e,s)=>{e.setAttribute("kind",s===0?"secondary":"primary")});const a=new CustomEvent("cds-btn-set-update",{bubbles:!0,cancelable:!0,composed:!0});this.dispatchEvent(a)}connectedCallback(){super.connectedCallback?.(),this.addEventListener("focusin",this._hideSiblingMargin),this.addEventListener("focusout",this._hideSiblingMargin)}render(){const{stacked:t}=this;return u`<slot
      class="${C({"cds--btn-set--stacked":t,"cds--btn-set":!0})}"
      part="button-set"
      @slotchange="${this._handleSlotChange}"></slot>`}static get selectorItem(){return"cds-button"}},c.styles=m,c);h([v({type:Boolean,reflect:!0})],p.prototype,"stacked",void 0);p=h([g("cds-button-set")],p);var i;let S=(i=class extends _{_handleClickLinkSkeleton(t){this.disabled&&(t.preventDefault(),t.stopPropagation())}render(){const{autofocus:t,disabled:a,download:e,href:s,hreflang:n,ping:l,rel:b,size:d,target:y,type:k}=this,$=C({"cds--btn":!0,"cds--skeleton":!0,[`cds--btn--${d}`]:d,[`cds--layout--size-${d}`]:d});return s?u`
          <a
            id="button"
            role="button"
            class="${$}"
            download="${o(e)}"
            href="${o(s)}"
            hreflang="${o(n)}"
            ping="${o(l)}"
            rel="${o(b)}"
            target="${o(y)}"
            type="${o(k)}"
            @click="${this._handleClickLinkSkeleton}"></a>
        `:u`
          <button
            id="button"
            class="${$}"
            ?autofocus="${t}"
            ?disabled="${a}"
            type="${o(k)}"></button>
        `}},i.styles=m,i);S=h([g("cds-button-skeleton")],S);
