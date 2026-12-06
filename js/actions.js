'use strict';

window.ubrActions = (() => {
    const paths = {
        wheel:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m1 0 5 1 3 7 3-7 5-1M7 9q5-4 10 0M10 12h4',
        chase:'M3 14l2-5h12l3 5v4H3zm2 4v2m12-2v2M6 14h2m7 0h2M9 5l3-3 3 3',
        exit:'M9 3H4v18h5m4-14 5 5-5 5m-5-5h12',
        enter:'M15 3h5v18h-5M8 7l5 5-5 5m-6-5h11',
        nearby:'M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12zm0-15a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
        online:'M12 2v9M7 5a8 8 0 1 0 10 0', map:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zm7-3v15m6-12v15',
        accept:'m3 12 6 6L21 5',decline:'m5 5 14 14m0-14L5 19',
        gas:'m9 3 7 1 1 14-3 3-7-1zM11 7l3 1m-4 3 4 1m-4 3 4 1',
        brake:'M3 5h18v9H3zm8 9v6m-5-9 3-4m2 4 3-4m2 4 3-4',
        hand:'M4 5a11 11 0 0 0 0 14M20 5a11 11 0 0 1 0 14M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4v5m0 2v1',
        radio:'m5 6 13-4M3 8h18v12H3zm4 4h5m-5 3h3m6-3a2 2 0 1 0 .01 0',
        left:'m15 4-8 8 8 8',right:'m9 4 8 8-8 8',play:'m8 4 12 8-12 8z'
    };
    const svg = id => '<svg class="ubr-action-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
    function button(el,id,label,key) {
        if (!el) return;
        el.setAttribute('aria-label',label);
        el.title=key ? label+' ('+key+')' : label;
        if(key) el.setAttribute('aria-keyshortcuts',key);
        if(el.dataset.actionIcon !== id || !el.querySelector('svg')) {
            el.innerHTML=svg(id);
            el.dataset.actionIcon=id;
        }
    }
    function hints(html,mode) {
        const row=document.createElement('div');
        row.innerHTML=html;
        const keys=mode==='pad' ? ['wheel','gas','brake','accept','decline','online','hand','map','radio'] :
            ['gas','brake','online','map','accept','decline','radio','hand'];
        row.querySelectorAll('kbd').forEach((el,i)=>{
            const k=el.textContent;
            el.outerHTML='<span title="'+k+'">'+svg(keys[i])+'</span>';
        });
        return row.innerHTML;
    }
    return {button,hints};
})();
