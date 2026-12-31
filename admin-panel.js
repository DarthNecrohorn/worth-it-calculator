'use strict';

(function(){
    const ADMIN_EMAIL = 'pedjasebez3545@gmail.com';
    let activeSection = 'home';
    let feedbackLoaded = false;
    let usageLoaded = false;
    let platformUsageLoaded = false;
    let moderationHistoryLoaded = false;
    let moderationHistoryOffset = 0;

    function $(id){ return document.getElementById(id); }

    function escapeHtml(value){
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    async function getSession(){
        if(!window.supabaseClient?.auth) return null;
        const result = await window.supabaseClient.auth.getSession();
        return result?.data?.session || null;
    }

    function isAdminSession(session){
        const email = String(session?.user?.email || '').trim().toLowerCase();
        return Boolean(session?.user?.id && email === ADMIN_EMAIL);
    }

    async function isAdmin(){
        try{
            return isAdminSession(await getSession());
        }catch(error){
            return false;
        }
    }

    // A delayed getSession() response must never override a newer sign-in,
    // account switch, or sign-out event.
    let adminButtonUpdateVersion = 0;

    function setStatus(message, type){
        const status = $('adminPanelStatus');
        if(!status) return;
        status.textContent = message || '';
        status.className = 'admin-panel-status' + (type ? ' ' + type : '');
    }

    function renderHome(){
        const content = $('adminPanelContent');
        if(!content) return;
        content.innerHTML = [
            '<div class="admin-panel-section-grid">',
                '<button type="button" class="admin-panel-section-button" data-admin-section="feedback" onclick="showAdminSection(\'feedback\')">',
                    '<span class="admin-panel-section-icon">🐞</span>',
                    '<span class="admin-panel-section-copy"><strong>Suggestions &amp; Bugs</strong><small>Read feedback privately</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
                '<button type="button" class="admin-panel-section-button" data-admin-section="usage" onclick="showAdminSection(\'usage\')">',
                    '<span class="admin-panel-section-icon">📊</span>',
                    '<span class="admin-panel-section-copy"><strong>API Usage</strong><small>Track external provider usage</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
                '<button type="button" class="admin-panel-section-button" data-admin-section="platform-usage" onclick="showAdminSection(\'platform-usage\')">',
                    '<span class="admin-panel-section-icon">⚙️</span>',
                    '<span class="admin-panel-section-copy"><strong>Platform Usage</strong><small>Cloudflare Workers, CPU &amp; D1</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
                '<button type="button" class="admin-panel-section-button" data-admin-section="reports" onclick="showAdminSection(&quot;reports&quot;)">',
                    '<span class="admin-panel-section-icon">⚑</span>',
                    '<span class="admin-panel-section-copy"><strong>User Reports</strong><small>Review and moderate profile reports</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
                '<button type="button" class="admin-panel-section-button" data-admin-section="moderation-history" onclick="showAdminSection(&quot;moderation-history&quot;)">',
                    '<span class="admin-panel-section-icon">🛡️</span>',
                    '<span class="admin-panel-section-copy"><strong>Moderation History</strong><small>Past warnings, chat mutes and account bans</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
                '<button type="button" class="admin-panel-section-button" data-admin-section="economy" onclick="showAdminSection(\'economy\')">',
                    '<span class="admin-panel-section-icon">◈</span>',
                    '<span class="admin-panel-section-copy"><strong>Economy &amp; Transactions</strong><small>CALC balances, subscriptions and purchase history</small></span>',
                    '<span class="admin-panel-section-arrow">›</span>',
                '</button>',
            '</div>'
        ].join('');
    }

    function renderSectionHeader(title, subtitle, icon){
        return [
            '<div class="admin-panel-section-head">',
                '<button type="button" class="admin-panel-back-button" onclick="showAdminSection(\'home\')" aria-label="Back to Admin Panel">‹</button>',
                '<div class="admin-panel-section-heading">',
                    '<span>' + icon + '</span>',
                    '<div><h4>' + escapeHtml(title) + '</h4><p>' + escapeHtml(subtitle) + '</p></div>',
                '</div>',
            '</div>'
        ].join('');
    }

    function setActiveNav(){
        document.querySelectorAll('.admin-panel-section-button').forEach(function(button){
            button.classList.toggle('active', button.dataset.adminSection === activeSection);
        });
    }


    async function loadEconomyOverview(){
        const area = $('adminEconomyArea');
        if(!area) return;
        area.innerHTML = '<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading CALC transactions…</div>';
        try{
            const session = await getSession();
            if(!session?.access_token) throw new Error('Please sign in again.');
            const result = await window.supabaseClient.rpc('calc_admin_overview');
            if(result.error) throw result.error;
            const overview = Array.isArray(result.data) ? result.data[0] : result.data;
            if(!overview || typeof overview !== 'object') throw new Error('No economy overview was returned.');
            const rows = Array.isArray(overview.transactions) ? overview.transactions : [];
            const number = value => Number(value || 0).toLocaleString(undefined,{maximumFractionDigits:3});
            const date = value => value ? new Date(value).toLocaleString() : '—';
            const cards = [
                ['Wallets',number(overview.wallet_count)],
                ['Premium Lite active',number(overview.active_premium_lite)],
                ['Premium active',number(overview.active_premium)],
                ['Outstanding CALC',number(overview.calc_balance_total)],
                ['Outstanding WIP',number(overview.wip_balance_total)]
            ];
            const table = rows.length ? '<div class="admin-platform-table-wrap"><table class="admin-platform-table"><thead><tr><th>Date</th><th>User</th><th>Type</th><th>Amount</th><th>Balance</th><th>Status</th></tr></thead><tbody>' +
                rows.map(item => {
                    const currency = item.currency === 'WIP' ? 'WIP' : 'CALC';
                    return '<tr><td>'+escapeHtml(date(item.created_at))+'</td><td>'+escapeHtml(item.username || item.email || 'Member')+'</td><td>'+escapeHtml(item.kind || '')+'</td><td>'+escapeHtml(number(item.amount))+' '+currency+'</td><td>'+escapeHtml(number(item.balance_after))+' '+currency+'</td><td>'+escapeHtml(item.status || '')+'</td></tr>';
                }).join('')+
                '</tbody></table></div>' : '<div class="admin-panel-empty"><span>◈</span><strong>No CALC transactions yet</strong><small>Daily rewards, calculator usage and subscription activity will appear here.</small></div>';
            area.innerHTML = '<div class="admin-usage-summary-grid">'+cards.map(card=>'<article class="admin-usage-summary-card"><span>'+escapeHtml(card[0])+'</span><strong>'+escapeHtml(card[1])+'</strong></article>').join('')+'</div>'+
                '<div class="admin-panel-list-head"><span>Latest '+rows.length+' transactions</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminEconomy()">↻ Refresh</button></div>'+table+
                '<div class="admin-panel-card" style="margin-top:16px"><strong>Bank payouts and payment provider</strong><p style="color:var(--muted);line-height:1.6;margin:8px 0 0">Bank account details are not stored in CalcaInfo. Connect and verify a payout account directly in the approved payment provider dashboard. Paid CALC packs and real-money Premium remain disabled until the provider approves the product and webhook integration is configured.</p></div>';
        }catch(error){
            const message = String(error?.message || 'Could not load the economy overview.');
            area.innerHTML = '<div class="admin-panel-error"><strong>Could not load CALC transactions</strong><span>'+escapeHtml(/PGRST202|calc_admin_overview|schema cache/i.test(message)?'Apply the CALC economy SQL migration in Supabase first.':message)+'</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminEconomy()">Try again</button></div>';
        }
    }
    async function refreshAdminEconomy(){
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        await loadEconomyOverview();
    }


    function isCommunityReportMigrationMissing(error){
        const code = String(error?.code || '');
        const message = String(error?.message || error?.details || '').toLowerCase();
        return ['42703','PGRST204','PGRST205'].includes(code) ||
            /admin_note|reviewed_at|schema cache|could not find the table|does not exist/.test(message);
    }
    async function loadUserReports(){
        const area = $('adminUserReportsArea');
        if(!area) return;
        area.innerHTML = '<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading user reports…</div>';
        try{
            const session = await getSession();
            if(!session?.access_token || !(await isAdmin())) throw new Error('Admin access required.');
            let migrationReady = true;
            let result = await window.supabaseClient.from('worth_it_user_reports')
                .select('id,created_at,reporter_worth_it_id,reported_worth_it_id,reported_username,reason,details,status,admin_note,reviewed_at')
                .order('created_at',{ascending:false}).limit(100);
            if(result.error && isCommunityReportMigrationMissing(result.error)){
                migrationReady = false;
                result = await window.supabaseClient.from('worth_it_user_reports')
                    .select('id,created_at,reporter_worth_it_id,reported_worth_it_id,reported_username,reason,details,status')
                    .order('created_at',{ascending:false}).limit(100);
            }
            if(result.error) throw result.error;
            const databaseRows = Array.isArray(result.data) ? result.data : [];
            const previewRows = window.worthItCommunityPreviewMode && typeof window.getWorthItPreviewReports === 'function'
                ? window.getWorthItPreviewReports().map(item=>({...item,_previewLocal:true})) : [];
            const rows = [...previewRows,...databaseRows.map(item=>({...item,_previewLocal:false}))];
            rows.sort((a,b)=>new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime());
            const readOnlyNotice = window.worthItCommunityPreviewMode || !migrationReady ?
                '<div class="admin-user-report-readonly-note"><strong>Live database reports are read-only in this Preview.</strong><span>Only reports created locally in this Preview can be moderated here. Live reports and real accounts are protected from Preview actions.</span></div>' : '';
            if(!rows.length){
                area.innerHTML = readOnlyNotice + '<div class="admin-panel-empty"><span>✓</span><strong>No user reports</strong><small>New profile reports will appear here after a member submits one.</small></div>';
                return;
            }
            area.innerHTML = readOnlyNotice +
                '<div class="admin-panel-list-head"><span>'+rows.length+' latest reports</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminUserReports()">↻ Refresh</button></div>' +
                '<div class="admin-user-reports-list">'+rows.map(item=>{
                    const date = item.created_at ? new Date(item.created_at).toLocaleString() : '—';
                    const reporter = item._previewLocal ? 'Preview test account' : (item.reporter_worth_it_id ? 'CalcaInfo ID '+item.reporter_worth_it_id : 'Member');
                    const reported = item.reported_worth_it_id ? 'CalcaInfo ID '+item.reported_worth_it_id : 'Unknown profile';
                    const options = ['open','reviewing','resolved','dismissed'].map(status=>'<option value="'+status+'"'+(item.status===status?' selected':'')+'>'+status.charAt(0).toUpperCase()+status.slice(1)+'</option>').join('');
                    const canModerate = item._previewLocal || (!window.worthItCommunityPreviewMode && migrationReady);
                    const moderation = canModerate ?
                        '<label>Status<select class="admin-user-report-status">'+options+'</select></label>'+
                        '<label>Private admin note<textarea class="admin-user-report-note" maxlength="1000" rows="2">'+escapeHtml(item.admin_note||'')+'</textarea></label>'+
                        '<div class="admin-moderation-controls">'+
                            '<label>Action<select class="admin-moderation-type" onchange="updateWorthItModerationControls(this)"><option value="warning">Warning</option><option value="mute">Mute chat</option><option value="ban">Ban account</option></select></label>'+
                            '<label class="admin-moderation-duration-label" hidden>Duration<select class="admin-moderation-duration" onchange="updateWorthItModerationControls(this)"><option value="3600">1 hour</option><option value="86400" selected>24 hours</option><option value="604800">7 days</option><option value="2592000">30 days</option><option value="31536000">1 year</option><option value="custom">Custom duration</option><option value="permanent">Permanent</option></select></label>'+
                            '<div class="admin-moderation-custom-duration" hidden>'+
                                '<label>Amount<input class="admin-moderation-custom-value" type="number" min="1" step="1" value="1" inputmode="numeric"></label>'+
                                '<label>Unit<select class="admin-moderation-custom-unit"><option value="60">Minutes</option><option value="3600" selected>Hours</option><option value="86400">Days</option><option value="604800">Weeks</option><option value="2592000">Months (30 days)</option><option value="31536000">Years (365 days)</option></select></label>'+
                            '</div>'+
                            '<label class="admin-moderation-reason-label">Reason<input class="admin-moderation-reason" maxlength="1000" placeholder="Explain why this action is being taken"></label>'+
                            '<button type="button" class="admin-panel-inline-button" onclick="applyWorthItModeration('+Number(item.reported_worth_it_id)+','+Number(item.id)+',this)">Apply action</button>'+
                        '</div>'+
                        '<button type="button" class="admin-panel-inline-button" onclick="moderateWorthItUserReport('+Number(item.id)+',this)">Save report status and note</button>'+
                        (item.reviewed_at?'<small>Last reviewed '+escapeHtml(new Date(item.reviewed_at).toLocaleString())+'</small>':'') :
                        '<p class="admin-user-report-readonly-hint">Status: <strong>'+escapeHtml(item.status||'open')+'</strong> · Database report is read-only until its moderation migration is installed in a staging database.</p>';
                    return '<article class="admin-user-report-card" data-report-id="'+Number(item.id)+'">'+
                        '<div class="admin-user-report-top"><div><strong>#'+Math.abs(Number(item.id))+' · '+escapeHtml(item.reason||'Other')+(item._previewLocal?' · Preview test':'')+'</strong><small>'+escapeHtml(date)+'</small></div><span>'+escapeHtml(item.status||'open')+'</span></div>'+
                        '<p><strong>Reported:</strong> '+escapeHtml(item.reported_display_name||item.reported_username||'CalcaInfo member')+' · '+escapeHtml(reported)+'</p>'+
                        '<p><strong>Submitted by:</strong> '+escapeHtml(reporter)+'</p>'+
                        '<p class="admin-user-report-details">'+escapeHtml(item.details||'No extra details provided.')+'</p>'+
                        moderation+
                    '</article>';
                }).join('')+'</div>';
            area.querySelectorAll('.admin-moderation-type').forEach(updateWorthItModerationControls);
        }catch(error){
            area.innerHTML = '<div class="admin-panel-error"><strong>Could not load user reports</strong><span>'+escapeHtml(error?.message||'Please check the report table setup and try again.')+'</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminUserReports()">Try again</button></div>';
        }
    }
    async function refreshAdminUserReports(){
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        await loadUserReports();
    }
    async function moderateWorthItUserReport(reportId,button){
        if(window.worthItCommunityPreviewMode && !(window.worthItCommunityPreviewMode === true && Number(reportId) < 0)){ setStatus('Live user reports cannot be changed from Preview.','error'); return; }
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        const card = button?.closest('.admin-user-report-card');
        const status = card?.querySelector('.admin-user-report-status')?.value || '';
        const note = card?.querySelector('.admin-user-report-note')?.value || '';
        const numericId = Number(reportId);
        const isPreviewLocal = window.worthItCommunityPreviewMode === true && Number.isSafeInteger(numericId) && numericId < 0;
        if((!isPreviewLocal && (!Number.isSafeInteger(numericId) || numericId<1)) || !card || button.disabled) return;
        button.disabled = true;
        try{
            let payload = null;
            if(isPreviewLocal){
                payload = await window.moderateWorthItPreviewReport(numericId,status,note);
            }else{
                const result = await window.supabaseClient.rpc('admin_update_worth_it_user_report',{
                    p_report_id:numericId,p_status:status,p_admin_note:note
                });
                if(result.error) throw result.error;
                payload = Array.isArray(result.data)?result.data[0]:result.data;
            }
            if(!payload?.success) throw new Error(payload?.code==='REPORT_NOT_FOUND'?'This report no longer exists.':'The moderation update was not saved.');
            setStatus('Report #'+Math.abs(numericId)+' updated.', 'success');
            await loadUserReports();
        }catch(error){
            setStatus(error?.message||'Could not update the report.','error');
            button.disabled = false;
        }
    }

    function updateWorthItModerationControls(control){
        const card=control?.closest('.admin-user-report-card');
        if(!card)return;
        const action=card.querySelector('.admin-moderation-type')?.value||'warning';
        const durationSelect=card.querySelector('.admin-moderation-duration');
        const durationLabel=card.querySelector('.admin-moderation-duration-label');
        const customDuration=card.querySelector('.admin-moderation-custom-duration');
        const customValue=card.querySelector('.admin-moderation-custom-value');
        const customUnit=card.querySelector('.admin-moderation-custom-unit');
        const isWarning=action==='warning';

        if(durationLabel)durationLabel.hidden=isWarning;
        if(durationSelect){
            durationSelect.disabled=isWarning;
            const permanentOption=durationSelect.querySelector('option[value="permanent"]');
            if(permanentOption){
                const canBePermanent=action==='ban';
                permanentOption.hidden=!canBePermanent;
                permanentOption.disabled=!canBePermanent;
            }
            if(action!=='ban'&&durationSelect.value==='permanent')durationSelect.value='86400';
        }
        if(customDuration)customDuration.hidden=isWarning||durationSelect?.value!=='custom';
        if(customValue)customValue.disabled=isWarning;
        if(customUnit)customUnit.disabled=isWarning;
    }

    function getWorthItModerationDuration(card,action){
        if(action==='warning')return {durationSeconds:null,isPermanent:false,label:''};

        const durationSelect=card?.querySelector('.admin-moderation-duration');
        const selected=durationSelect?.value||'';
        if(selected==='permanent'){
            if(action!=='ban')throw new Error('Only account bans can be permanent.');
            return {durationSeconds:null,isPermanent:true,label:'permanent'};
        }

        let durationSeconds=0;
        let label='';
        if(selected==='custom'){
            const amount=Number(card?.querySelector('.admin-moderation-custom-value')?.value);
            const unitSeconds=Number(card?.querySelector('.admin-moderation-custom-unit')?.value);
            if(!Number.isSafeInteger(amount)||amount<1||!Number.isSafeInteger(unitSeconds)||unitSeconds<=0){
                throw new Error('Enter a valid whole-number custom duration and choose a unit.');
            }
            durationSeconds=amount*unitSeconds;
            if(!Number.isSafeInteger(durationSeconds)||durationSeconds<60||durationSeconds>315360000){
                throw new Error('Custom duration must be between 1 minute and 10 years.');
            }
            const unitLabel=card?.querySelector('.admin-moderation-custom-unit')?.selectedOptions?.[0]?.textContent?.trim()||'units';
            label=amount+' '+unitLabel.toLowerCase();
        }else{
            durationSeconds=Number(selected);
            if(!Number.isSafeInteger(durationSeconds)||durationSeconds<60||durationSeconds>315360000){
                throw new Error('Choose a duration between 1 minute and 10 years.');
            }
            label=durationSelect?.selectedOptions?.[0]?.textContent?.trim()||'selected duration';
        }
        return {durationSeconds,isPermanent:false,label};
    }

    async function applyWorthItModeration(worthItId,reportId,button){
        if(window.worthItCommunityPreviewMode){ setStatus('Bans, mutes and warnings are disabled in Preview to protect real accounts.','error'); return; }
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        const card=button?.closest('.admin-user-report-card');
        const action=card?.querySelector('.admin-moderation-type')?.value||'';
        const reason=card?.querySelector('.admin-moderation-reason')?.value.trim()||'';
        if(!reason){setStatus('Enter a reason before applying a moderation action.','error');return;}
        let durationConfig;
        try{
            durationConfig=getWorthItModerationDuration(card,action);
        }catch(error){
            setStatus(error?.message||'Choose a valid moderation duration.','error');
            return;
        }
        const actionLabel=action.charAt(0).toUpperCase()+action.slice(1);
        const durationText=durationConfig.label?' for '+durationConfig.label:'';
        if(!window.confirm('Apply '+actionLabel+durationText+' to CalcaInfo ID '+worthItId+'?'))return;
        button.disabled=true;
        try{
            const result=await window.supabaseClient.rpc('admin_apply_worth_it_moderation',{
                p_user_worth_it_id:Number(worthItId),p_action_type:action,p_reason:reason,
                p_duration_seconds:durationConfig.durationSeconds,
                p_is_permanent:durationConfig.isPermanent,p_admin_note:card?.querySelector('.admin-user-report-note')?.value||'',
                p_report_id:Number(reportId)
            });
            if(result.error)throw result.error;
            const payload=Array.isArray(result.data)?result.data[0]:result.data;
            if(!payload?.success)throw new Error('The moderation action was not applied.');
            setStatus(actionLabel+' applied successfully'+(durationText?' ('+durationConfig.label+')':''), 'success');
            await loadUserReports();
        }catch(error){
            setStatus(error?.message||'Could not apply moderation. Apply the community moderation SQL migration first.','error');
            button.disabled=false;
        }
    }


    function formatModerationDuration(item){
        if(item?.is_permanent) return 'Permanent';
        const seconds=Number(item?.duration_seconds);
        if(!Number.isFinite(seconds)||seconds<=0)return item?.action_type==='warning'?'Until acknowledged':'—';
        if(seconds%31536000===0)return (seconds/31536000)+' year(s)';
        if(seconds%2592000===0)return (seconds/2592000)+' month(s)';
        if(seconds%604800===0)return (seconds/604800)+' week(s)';
        if(seconds%86400===0)return (seconds/86400)+' day(s)';
        if(seconds%3600===0)return (seconds/3600)+' hour(s)';
        if(seconds%60===0)return (seconds/60)+' minute(s)';
        return seconds+' seconds';
    }
    function moderationStatusLabel(status){
        return ({
            active:'Active',
            pending:'Awaiting acknowledgement',
            acknowledged:'Acknowledged',
            expired:'Expired',
            revoked:'Revoked'
        })[String(status||'').toLowerCase()]||'Unknown';
    }
    async function loadModerationHistory(){
        const area=$('adminModerationHistoryArea');
        if(!area)return;
        try{
            const session=await getSession();
            if(!session?.access_token||!(await isAdmin()))throw new Error('Admin access required.');
            if(!area.querySelector('.admin-moderation-history-toolbar')){
                area.innerHTML=
                    '<form class="admin-moderation-history-toolbar" id="adminModerationHistoryFilters">'+
                        '<label>Action type<select id="adminModerationHistoryType"><option value="all">All actions</option><option value="ban">Account bans</option><option value="mute">Chat mutes</option><option value="warning">Warnings</option></select></label>'+
                        '<label>Status<select id="adminModerationHistoryStatus"><option value="all">All statuses</option><option value="active">Active</option><option value="pending">Awaiting acknowledgement</option><option value="acknowledged">Acknowledged</option><option value="expired">Expired</option><option value="revoked">Revoked</option></select></label>'+
                        '<label class="admin-moderation-history-search">Search<input id="adminModerationHistorySearch" type="search" maxlength="80" placeholder="Username, reason or CalcaInfo ID"></label>'+
                        '<div class="admin-moderation-history-toolbar-actions"><button type="submit" class="admin-panel-inline-button">Apply filters</button><button type="button" class="admin-panel-inline-button" id="adminModerationHistoryRefresh">↻ Refresh</button></div>'+
                    '</form><div id="adminModerationHistoryResults" aria-live="polite"></div>';
                $('adminModerationHistoryFilters')?.addEventListener('submit',event=>{
                    event.preventDefault();
                    moderationHistoryOffset = 0;
                    void refreshAdminModerationHistory();
                });
                $('adminModerationHistoryRefresh')?.addEventListener('click',()=>void refreshAdminModerationHistory());
            }
            const resultsArea=$('adminModerationHistoryResults');
            if(!resultsArea)return;
            resultsArea.innerHTML='<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading moderation history…</div>';
            const actionType=$('adminModerationHistoryType')?.value||'all';
            const status=$('adminModerationHistoryStatus')?.value||'all';
            const search=String($('adminModerationHistorySearch')?.value||'').trim().slice(0,80);
            const result=await window.supabaseClient.rpc('admin_list_worth_it_moderation_actions',{
                p_action_type:actionType,p_status:status,p_search:search,p_limit:100,p_offset:moderationHistoryOffset
            });
            if(result.error){
                const message=String(result.error.message||'');
                if(/admin_list_worth_it_moderation_actions|PGRST202|schema cache|does not exist/i.test(message)){
                    throw new Error('The moderation-history database function is not installed yet. Apply supabase/worth-it-moderation-history.sql in the production Supabase SQL Editor.');
                }
                throw result.error;
            }
            const rows=Array.isArray(result.data)?result.data:[];
            moderationHistoryLoaded=true;
            if(!rows.length){
                resultsArea.innerHTML='<div class="admin-panel-empty admin-moderation-history-empty"><span>🛡️</span><strong>No moderation actions found</strong><small>'+
                    (actionType==='all'&&status==='all'&&!search
                        ?'Warnings, chat mutes and account bans will appear here after an administrator records an action.'
                        :'Try changing the filters. No matching moderation records were found.')+
                    '</small></div>';
                return;
            }
            const cards=rows.map(item=>{
                const action=String(item.action_type||'unknown').toLowerCase();
                const safeAction=['ban','mute','warning'].includes(action)?action:'unknown';
                const statusValue=String(item.status||'').toLowerCase();
                const safeStatus=['active','pending','acknowledged','expired','revoked'].includes(statusValue)?statusValue:'unknown';
                const userLabel=item.username?'@'+item.username:(item.worth_it_id?'CalcaInfo ID '+item.worth_it_id:'Unavailable profile');
                const created=item.created_at?new Date(item.created_at).toLocaleString():'—';
                const expiry=item.is_permanent?'No expiry':(item.expires_at?new Date(item.expires_at).toLocaleString():(action==='warning'?'Until acknowledged':'—'));
                const canRevoke=safeStatus==='active'||safeStatus==='pending';
                const actionId=String(item.action_id||'');
                return '<article class="admin-moderation-history-card" data-action-id="'+escapeHtml(actionId)+'" data-admin-note="'+escapeHtml(item.admin_note||'')+'">'+
                    '<div class="admin-moderation-history-card-head"><div>'+
                        '<span class="admin-moderation-history-type is-'+safeAction+'">'+escapeHtml(safeAction==='ban'?'Account ban':safeAction==='mute'?'Chat mute':safeAction==='warning'?'Warning':'Moderation')+'</span>'+
                        '<strong>'+escapeHtml(userLabel)+'</strong><small>Record '+escapeHtml(actionId.slice(0,8))+(item.worth_it_id?' · CalcaInfo ID '+escapeHtml(item.worth_it_id):'')+'</small>'+
                    '</div><span class="admin-moderation-history-status is-'+safeStatus+'">'+escapeHtml(moderationStatusLabel(safeStatus))+'</span></div>'+
                    '<p class="admin-moderation-history-reason">'+escapeHtml(item.reason||'No reason provided.')+'</p>'+
                    '<div class="admin-moderation-history-meta"><span><small>Applied</small><strong>'+escapeHtml(created)+'</strong></span><span><small>Duration</small><strong>'+escapeHtml(formatModerationDuration(item))+'</strong></span><span><small>Ends</small><strong>'+escapeHtml(expiry)+'</strong></span></div>'+
                    (item.admin_note?'<p class="admin-moderation-history-note"><small>Private admin note</small>'+escapeHtml(item.admin_note)+'</p>':'')+
                    (item.acknowledged_at?'<p class="admin-moderation-history-footnote">Acknowledged '+escapeHtml(new Date(item.acknowledged_at).toLocaleString())+'</p>':'')+
                    (item.revoked_at?'<p class="admin-moderation-history-footnote">Revoked '+escapeHtml(new Date(item.revoked_at).toLocaleString())+'</p>':'')+
                    (item.report_id?'<p class="admin-moderation-history-footnote">Linked report #'+escapeHtml(item.report_id)+'</p>':'')+
                    (canRevoke?'<div class="admin-moderation-history-actions"><button type="button" class="admin-panel-inline-button" data-moderation-revoke>Revoke action</button></div>':'')+
                '</article>';
            }).join('');
            const totalCount=Math.max(rows.length,Number(rows[0]?.total_count)||rows.length);
            const firstRecord=moderationHistoryOffset+1;
            const lastRecord=moderationHistoryOffset+rows.length;
            resultsArea.innerHTML='<div class="admin-panel-list-head"><span>Showing '+firstRecord+'–'+lastRecord+' of '+totalCount+' moderation records</span></div><div class="admin-moderation-history-list">'+cards+'</div>'+
                '<div class="admin-moderation-history-pagination">'+
                    '<button type="button" class="admin-panel-inline-button" data-history-page="previous" '+(moderationHistoryOffset<=0?'disabled':'')+'>← Previous</button>'+
                    '<span>Page '+(Math.floor(moderationHistoryOffset/100)+1)+'</span>'+
                    '<button type="button" class="admin-panel-inline-button" data-history-page="next" '+(moderationHistoryOffset+rows.length>=totalCount?'disabled':'')+'>Next →</button>'+
                '</div>';
            resultsArea.querySelector('[data-history-page="previous"]')?.addEventListener('click',()=>{
                moderationHistoryOffset=Math.max(0,moderationHistoryOffset-100);
                void loadModerationHistory();
            });
            resultsArea.querySelector('[data-history-page="next"]')?.addEventListener('click',()=>{
                if(moderationHistoryOffset+rows.length<totalCount){
                    moderationHistoryOffset+=100;
                    void loadModerationHistory();
                }
            });
            resultsArea.querySelectorAll('[data-moderation-revoke]').forEach(button=>{
                button.addEventListener('click',()=>{
                    const card=button.closest('.admin-moderation-history-card');
                    void revokeWorthItModerationAction(card?.dataset.actionId,button,card?.dataset.adminNote||'');
                });
            });
        }catch(error){
            const target=$('adminModerationHistoryResults')||area;
            target.innerHTML='<div class="admin-panel-error"><strong>Could not load moderation history</strong><span>'+escapeHtml(error?.message||'Please try again.')+'</span><button type="button" class="admin-panel-inline-button" id="adminModerationHistoryTryAgain">Try again</button></div>';
            $('adminModerationHistoryTryAgain')?.addEventListener('click',()=>void refreshAdminModerationHistory());
        }
    }
    async function revokeWorthItModerationAction(actionId,button,existingNote){
        if(window.worthItCommunityPreviewMode){setStatus('Live moderation actions cannot be changed from Preview.','error');return;}
        if(!(await isAdmin())){closeAdminPanel();return;}
        const id=String(actionId||'').trim().toLowerCase();
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)||!button||button.disabled)return;
        if(!window.confirm('Revoke this moderation action? The audit record will remain in Moderation History.'))return;
        button.disabled=true;
        try{
            const note=String(existingNote||'').trim();
            const adminNote=((note?note+' · ':'')+'Revoked from Admin Panel').slice(0,2000);
            const result=await window.supabaseClient.rpc('admin_revoke_worth_it_moderation',{p_action_id:id,p_admin_note:adminNote});
            if(result.error)throw result.error;
            const payload=Array.isArray(result.data)?result.data[0]:result.data;
            if(!payload?.success)throw new Error('This moderation action could not be revoked. It may already have changed.');
            setStatus('Moderation action revoked. The history record was retained.','success');
            moderationHistoryOffset=0;
            await loadModerationHistory();
        }catch(error){
            setStatus(error?.message||'Could not revoke the moderation action.','error');
            button.disabled=false;
        }
    }
    async function refreshAdminModerationHistory(){
        if(!(await isAdmin())){closeAdminPanel();return;}
        await loadModerationHistory();
    }

    async function showAdminSection(section){
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        activeSection =
            section === 'feedback' ||
            section === 'usage' ||
            section === 'platform-usage' ||
            section === 'reports' ||
            section === 'moderation-history' ||
            section === 'economy'
                ? section
                : 'home';
        setStatus('');
        const content = $('adminPanelContent');
        if(!content) return;
        if(activeSection === 'home'){
            renderHome();
            setActiveNav();
            return;
        }
        if(activeSection === 'feedback'){
            content.innerHTML = renderSectionHeader('Suggestions & Bugs','Private feedback from CalcaInfo users.','🐞') + '<div id="adminFeedbackArea"></div>';
            setActiveNav();
            feedbackLoaded = false;
            await loadFeedback();
            return;
        }
        if(activeSection === 'reports'){
            content.innerHTML = renderSectionHeader('User Reports','Private reports submitted by CalcaInfo members.','⚑') + '<div id="adminUserReportsArea"></div>';
            setActiveNav();
            await loadUserReports();
            return;
        }
        if(activeSection === 'moderation-history'){
            content.innerHTML = renderSectionHeader('Moderation History','Auditable warnings, chat mutes and account bans.','🛡️') + '<div id="adminModerationHistoryArea"></div>';
            setActiveNav();
            moderationHistoryLoaded = false;
            await loadModerationHistory();
            return;
        }
        if(activeSection === 'economy'){
            content.innerHTML = renderSectionHeader('Economy & Transactions','Private CALC balances, subscription activity and purchase history.','◈') + '<div id="adminEconomyArea"></div>';
            setActiveNav();
            await loadEconomyOverview();
            return;
        }
        if(activeSection === 'platform-usage'){
            content.innerHTML = renderSectionHeader('Platform Usage','Cloudflare Workers, execution time and D1 resource usage.','⚙️') + '<div id="adminPlatformUsageArea"></div>';
            setActiveNav();
            platformUsageLoaded = false;
            await loadPlatformUsage();
            return;
        }
        content.innerHTML = renderSectionHeader('API Usage','Tracked external-provider API usage.','📊') + '<div id="adminUsageArea"></div>';
        setActiveNav();
        usageLoaded = false;
        await loadUsage();
    }

    async function openAdminPanel(){
        if(!(await isAdmin())) return;
        const overlay = $('adminPanelOverlay');
        if(!overlay) return;
        overlay.classList.add('open');
        activeSection = 'home';
        feedbackLoaded = false;
        usageLoaded = false;
        platformUsageLoaded = false;
        setStatus('');
        renderHome();
        setActiveNav();
    }

    function closeAdminPanel(){ $('adminPanelOverlay')?.classList.remove('open'); }

    function renderFeedbackItem(item){
        const type = item?.type === 'suggestion' ? '💡 Suggestion' : '🐞 Bug';
        const date = item?.created_at ? new Date(item.created_at).toLocaleString() : 'Unknown date';
        const id = Number(item?.id);
        return [
            '<article class="admin-feedback-modern-item" data-feedback-id="'+id+'">',
                '<div class="admin-feedback-modern-head"><span class="admin-feedback-modern-type">' + type + '</span><time>' + escapeHtml(date) + '</time></div>',
                '<div class="admin-feedback-modern-message">' + escapeHtml(item?.message || '') + '</div>',
                '<div class="admin-feedback-modern-page">Page: ' + escapeHtml(item?.page || 'Unknown') + '</div>',
                '<button type="button" class="admin-feedback-delete" aria-label="Delete this feedback" title="Delete feedback" onclick="deleteAdminFeedback('+id+',this)">✕</button>',
            '</article>'
        ].join('');
    }

    async function loadFeedback(){
        const area = $('adminFeedbackArea');
        if(!area || feedbackLoaded) return;
        area.innerHTML = '<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading feedback...</div>';
        try{
            const session = await getSession();
            if(!session?.access_token) throw new Error('Please sign in again.');
            const response = await fetch('/api/admin-feedback',{ method:'GET', headers:{ Authorization:'Bearer ' + session.access_token }, cache:'no-store' });
            const result = await response.json().catch(function(){ return {}; });
            if(response.status === 403) throw new Error('Access denied.');
            if(!response.ok) throw new Error(result.error || 'Could not load feedback.');
            const feedback = Array.isArray(result.feedback) ? result.feedback : [];
            const bugs = feedback.filter(item => item?.type === 'bug');
            const suggestions = feedback.filter(item => item?.type === 'suggestion');
            const group = (title, icon, items, key) => '<section class="admin-feedback-group" aria-label="'+title+'"><header><h5>'+icon+' '+title+'</h5><span>'+items.length+'</span></header>' +
                (items.length ? '<div class="admin-feedback-modern-list">'+items.map(renderFeedbackItem).join('')+'</div>' :
                '<div class="admin-feedback-group-empty">No '+key+' submitted yet.</div>') + '</section>';
            area.innerHTML = '<div class="admin-panel-list-head"><span>' + feedback.length + ' feedback item' + (feedback.length === 1 ? '' : 's') + '</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminFeedback()">↻ Refresh</button></div>' +
                '<div class="admin-feedback-groups">' + group('Bugs','🐞',bugs,'bugs') + group('Suggestions','💡',suggestions,'suggestions') + '</div>';
            feedbackLoaded = true;
        }catch(error){
            area.innerHTML = '<div class="admin-panel-error"><strong>Could not load feedback</strong><span>' + escapeHtml(error?.message || 'Please try again.') + '</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminFeedback()">Try again</button></div>';
        }
    }

    async function deleteAdminFeedback(feedbackId,button){
        if(window.worthItCommunityPreviewMode){ setStatus('Deleting live feedback is disabled in Preview.','error'); return; }
        if(!(await isAdmin())){ closeAdminPanel(); return; }
        const id=Number(feedbackId);
        if(!Number.isSafeInteger(id)||id<1||!button||button.disabled)return;
        if(!window.confirm('Delete this feedback item permanently?'))return;
        button.disabled=true;
        try{
            const result=await window.supabaseClient.rpc('admin_delete_worth_it_feedback',{p_feedback_id:id});
            if(result.error)throw result.error;
            const payload=Array.isArray(result.data)?result.data[0]:result.data;
            if(!payload?.success)throw new Error('This feedback item could not be deleted.');
            feedbackLoaded=false;
            await loadFeedback();
            setStatus('Feedback item deleted.','success');
        }catch(error){
            button.disabled=false;
            setStatus(error?.message||'Could not delete feedback. Apply the moderation SQL migration first.','error');
        }
    }

    async function refreshAdminFeedback(){ feedbackLoaded = false; await loadFeedback(); }

    function formatNumber(value){ return Number(value || 0).toLocaleString(); }
    function formatDateTime(value){
        if(!value) return '—';
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
    }

    function renderUsageCard(api){
        const configured =
            Boolean(
                api?.configured
            );

        const quotaType =
            String(
                api?.quotaType || "dynamic"
            );

        const isGrouped =
            api?.usageTrackedSeparately === false;

        const hasTodayRemaining =
            api?.todayRemaining !== null &&
            api?.todayRemaining !== undefined;

        const hasMonthRemaining =
            api?.monthRemaining !== null &&
            api?.monthRemaining !== undefined;

        const remainingValue =
            isGrouped
                ? "Grouped"
                : hasTodayRemaining
                    ? formatNumber(api.todayRemaining)
                    : hasMonthRemaining
                        ? formatNumber(api.monthRemaining)
                        : quotaType === "none"
                            ? "∞"
                            : quotaType === "dynamic"
                                ? "Account"
                                : "Provider";

        const remainingLabel =
            isGrouped
                ? "Usage tracking"
                : hasTodayRemaining
                    ? "Remaining today"
                    : hasMonthRemaining
                        ? "Remaining this month"
                        : quotaType === "none"
                            ? "No fixed quota"
                            : "Quota availability";

        const remainingDetail =
            isGrouped
                ? (
                    api?.trackingGroup
                        ? "Included in: " + api.trackingGroup
                        : "Included in grouped service tracking"
                )
                : hasTodayRemaining
                    ? (
                        api?.quotaLabel ||
                        "Daily limit"
                    )
                    : hasMonthRemaining
                        ? (
                            api?.quotaLabel ||
                            "Monthly limit"
                        )
                        : (
                            api?.quotaLabel ||
                            "Provider/account dependent"
                        );

        const secondaryRemaining =
            !isGrouped &&
            api?.monthRemaining !== null &&
            api?.monthRemaining !== undefined
                ? formatNumber(
                    api.monthRemaining
                )
                : null;

        const metricValue = value =>
            isGrouped
                ? "—"
                : formatNumber(value);

        const trackedValue =
            isGrouped
                ? "Grouped tracker"
                : formatDateTime(api?.lastSeenAt);

        return [
            '<article class="admin-usage-card">',
                '<div class="admin-usage-card-top">',
                    '<div>',
                        '<span class="admin-usage-category">' +
                            escapeHtml(
                                api?.category ||
                                "API"
                            ) +
                        '</span>',
                        '<h5>' +
                            escapeHtml(
                                api?.emoji ||
                                "🔌"
                            ) +
                            ' ' +
                            escapeHtml(
                                api?.name ||
                                "API"
                            ) +
                        '</h5>',
                    '</div>',
                    '<span class="admin-usage-status ' +
                        (
                            configured
                                ? "is-configured"
                                : "is-missing"
                        ) +
                    '"><i></i>' +
                        (
                            api?.configurationLabel ||
                            (
                                configured
                                    ? "Configured"
                                    : "Missing key"
                            )
                        ) +
                    '</span>',
                '</div>',
                '<p class="admin-usage-provider">' +
                    escapeHtml(
                        api?.provider ||
                        "Unknown provider"
                    ) +
                '</p>',
                '<div class="admin-usage-main-number">',
                    '<strong>' +
                        escapeHtml(
                            remainingValue
                        ) +
                    '</strong>',
                    '<span>' +
                        escapeHtml(
                            remainingLabel
                        ) +
                    '</span>',
                '</div>',
                '<div class="admin-usage-remaining-detail">' +
                    escapeHtml(
                        secondaryRemaining !== null
                            ? (
                                "This month: " +
                                secondaryRemaining
                            )
                            : remainingDetail
                    ) +
                '</div>',
                '<div class="admin-usage-metrics">',
                    '<div>',
                        '<span>Used today</span>',
                        '<strong>' +
                            metricValue(
                                api?.todayRequests
                            ) +
                        '</strong>',
                    '</div>',
                    '<div>',
                        '<span>This month</span>',
                        '<strong>' +
                            metricValue(
                                api?.monthRequests
                            ) +
                        '</strong>',
                    '</div>',
                    '<div>',
                        '<span>Last 30 days</span>',
                        '<strong>' +
                            metricValue(
                                api?.last30DaysRequests
                            ) +
                        '</strong>',
                    '</div>',
                '</div>',
                '<div class="admin-usage-meta">',
                    '<div>',
                        '<span>Quota</span>',
                        '<strong>' +
                            escapeHtml(
                                api?.quotaLabel ||
                                "Provider dependent"
                            ) +
                        '</strong>',
                    '</div>',
                    '<div>',
                        '<span>Last tracked</span>',
                        '<strong>' +
                            escapeHtml(
                                trackedValue
                            ) +
                        '</strong>',
                    '</div>',
                '</div>',
            '</article>'
        ].join('');
    }

    async function loadUsage(){
        const area = $('adminUsageArea');
        if(!area || usageLoaded) return;
        area.innerHTML = '<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading API usage...</div>';
        try{
            const session = await getSession();
            if(!session?.access_token) throw new Error('Please sign in again.');
            const response = await fetch('/api/admin-stats',{ method:'GET', headers:{ Authorization:'Bearer ' + session.access_token }, cache:'no-store' });
            const result = await response.json().catch(function(){ return {}; });
            if(response.status === 403) throw new Error('Access denied.');
            if(!response.ok) throw new Error(result.error || 'Could not load API usage.');
            const apis = Array.isArray(result.apis) ? result.apis : [];
            const total = apis.reduce(function(sum,api){ return sum + Number(api.totalRequests || 0); },0);
            const month = apis.reduce(function(sum,api){ return sum + Number(api.monthRequests || 0); },0);
            const last30 = apis.reduce(function(sum,api){ return sum + Number(api.last30DaysRequests || 0); },0);
            area.innerHTML = [
                '<div class="admin-usage-summary-grid">',
                    '<div class="admin-usage-summary-card"><span>Total tracked</span><strong>' + formatNumber(total) + '</strong><small>Since tracking began</small></div>',
                    '<div class="admin-usage-summary-card"><span>This month</span><strong>' + formatNumber(month) + '</strong><small>Current calendar month</small></div>',
                    '<div class="admin-usage-summary-card"><span>Last 30 days</span><strong>' + formatNumber(last30) + '</strong><small>Rolling 30-day window</small></div>',
                '</div>',
                '<div class="admin-usage-note"><span>ℹ️</span><div><strong>Usage tracking</strong><p>These counters track requests handled by the CalcaInfo backend. Provider dashboards can show lower numbers because caching can prevent an upstream request.</p></div></div>',
                '<div class="admin-usage-toolbar"><span>' + apis.length + ' API services</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminUsage()">↻ Refresh</button></div>',
                '<div class="admin-usage-grid">' + apis.map(renderUsageCard).join('') + '</div>',
                '<div class="admin-usage-footer">Tracking starts from the deployment that enabled this feature. Historical provider usage cannot be reconstructed from the website itself.</div>'
            ].join('');
            usageLoaded = true;
        }catch(error){
            area.innerHTML = '<div class="admin-panel-error"><strong>Could not load API usage</strong><span>' + escapeHtml(error?.message || 'Please try again.') + '</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminUsage()">Try again</button></div>';
        }
    }

    async function refreshAdminUsage(){ usageLoaded = false; await loadUsage(); }


    function formatDecimal(value, digits = 2){
        const numeric = Number(value || 0);
        return Number.isFinite(numeric)
            ? numeric.toLocaleString(undefined, { maximumFractionDigits: digits })
            : '0';
    }

    function formatPlatformDateTime(value){
        if(!value) return '—';
        const date = new Date(value);
        if(Number.isNaN(date.getTime())) return '—';
        return date.toLocaleString('en-GB', {
            timeZone: 'UTC',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    }

    function formatBytes(value){
        const bytes = Math.max(0, Number(value) || 0);
        if(bytes < 1024) return formatNumber(bytes) + ' B';
        const units = ['KB','MB','GB','TB'];
        let amount = bytes / 1024;
        let index = 0;
        while(amount >= 1024 && index < units.length - 1){
            amount /= 1024;
            index += 1;
        }
        return formatDecimal(amount, 2) + ' ' + units[index];
    }

    function renderPlatformMetric(label, value, suffix = ''){
        return '<div class="admin-platform-metric">' +
            '<span>' + escapeHtml(label) + '</span>' +
            '<strong>' + escapeHtml(value) + '</strong>' +
            (suffix ? '<small>' + escapeHtml(suffix) + '</small>' : '') +
        '</div>';
    }

    function renderWorkerPeriod(title, period){
        const wallTime = Number(period?.wallTimeMs || 0);
        const cpuMedian = period?.cpuTimeP50Ms;
        const cpuP99 = period?.cpuTimeP99Ms;
        return [
            '<article class="admin-usage-card admin-platform-period-card">',
                '<div class="admin-usage-card-top"><div><span class="admin-usage-category">Pages Functions</span><h5>' + escapeHtml(title) + '</h5></div></div>',
                '<div class="admin-platform-metric-grid">',
                    renderPlatformMetric('Function requests', formatNumber(period?.requests)),
                    renderPlatformMetric('Errors', formatNumber(period?.errors)),
                    renderPlatformMetric('Subrequests', formatNumber(period?.subrequests), 'Outbound requests from Functions'),
                    renderPlatformMetric('CPU time (P50 median)', cpuMedian == null ? 'Unavailable' : formatDecimal(cpuMedian, 3) + ' ms', 'P99: ' + (cpuP99 == null ? 'Unavailable' : formatDecimal(cpuP99, 3) + ' ms') + ' per execution'),
                    renderPlatformMetric('Wall time total', formatDecimal(wallTime, 2) + ' ms', formatDecimal(period?.averageWallTimeMs, 3) + ' ms / request average'),
                '</div>',
            '</article>'
        ].join('');
    }

    function renderD1Period(title, period){
        return [
            '<article class="admin-platform-period-card">',
                '<h6>' + escapeHtml(title) + '</h6>',
                '<div class="admin-platform-metric-grid">',
                    renderPlatformMetric('Read queries', formatNumber(period?.readQueries)),
                    renderPlatformMetric('Write queries', formatNumber(period?.writeQueries)),
                    renderPlatformMetric('Rows read', formatNumber(period?.rowsRead)),
                    renderPlatformMetric('Rows written', formatNumber(period?.rowsWritten)),
                    renderPlatformMetric('Estimated query time', formatDecimal(period?.queryTimeMs, 2) + ' ms', formatDecimal(period?.averageQueryTimeMs, 4) + ' ms weighted average per query'),
                    renderPlatformMetric('Query response', formatBytes(period?.responseBytes)),
                '</div>',
            '</article>'
        ].join('');
    }

    function renderD1Database(database){
        const id = String(database?.id || '');
        const name = String(database?.name || id || 'D1 database');
        const sizeDate = database?.storageAsOf
            ? 'Last metric: ' + database.storageAsOf
            : 'Storage metric not available yet';
        return [
            '<article class="admin-platform-database">',
                '<div class="admin-platform-database-head">',
                    '<div><span class="admin-usage-category">Cloudflare D1</span><h5>' + escapeHtml(name) + '</h5><small>' + escapeHtml(id) + '</small></div>',
                    '<div class="admin-platform-database-size"><span>Database size</span><strong>' + escapeHtml(formatBytes(database?.storageBytes)) + '</strong><small>' + escapeHtml(sizeDate) + '</small></div>',
                '</div>',
                '<div class="admin-platform-periods">',
                    renderD1Period('Today (UTC)', database?.today),
                    renderD1Period('This month (UTC)', database?.month),
                    renderD1Period('Last 30 days', database?.last30Days),
                '</div>',
            '</article>'
        ].join('');
    }

    function renderPlatformConfigurationRequired(){
        return [
            '<div class="admin-platform-setup">',
                '<div class="admin-platform-setup-icon">🔐</div>',
                '<h5>Connect Cloudflare read-only analytics</h5>',
                '<p>This section reads Cloudflare’s own Workers and D1 metrics. It is separate from API Usage and does not create any additional D1 writes.</p>',
                '<ol>',
                    '<li>In Cloudflare, open <strong>Manage Account → API Tokens</strong> and create a custom token with <strong>Account Analytics Read</strong>.</li>',
                    '<li>Add the account-level <strong>D1 Read</strong> permission if you want database names and current database size to be shown. Analytics data may still be available without it, but database labels can fall back to IDs.</li>',
                    '<li>In <strong>Workers &amp; Pages → worth-it-calculator → Settings → Variables and Secrets</strong>, add <code>CLOUDFLARE_ACCOUNT_ID</code> as a plain-text variable and <code>CLOUDFLARE_API_TOKEN</code> as a secret.</li>',
                    '<li>Save the settings and redeploy the Pages project so the Functions receive the new values.</li>',
                '</ol>',
                '<p class="admin-platform-setup-footnote">Optional: set <code>CLOUDFLARE_PAGES_FUNCTION_SCRIPT_NAME</code> if the Pages Functions script cannot be detected automatically, or <code>CLOUDFLARE_D1_DATABASE_ID</code> to restrict metrics to one database.</p>',
                '<button type="button" class="admin-panel-inline-button" onclick="refreshAdminPlatformUsage()">↻ Check again</button>',
            '</div>'
        ].join('');
    }

    async function loadPlatformUsage(){
        const area = $('adminPlatformUsageArea');
        if(!area || platformUsageLoaded) return;
        area.innerHTML = '<div class="admin-panel-loading"><span class="admin-panel-spinner"></span>Loading Cloudflare platform usage...</div>';

        try{
            const session = await getSession();
            if(!session?.access_token) throw new Error('Please sign in again.');

            const response = await fetch('/api/admin-platform-usage', {
                method: 'GET',
                headers: { Authorization: 'Bearer ' + session.access_token },
                cache: 'no-store'
            });

            const result = await response.json().catch(function(){ return {}; });

            if(response.status === 403 || response.status === 401){
                throw new Error(response.status === 403 ? 'Access denied.' : 'Please sign in again.');
            }

            if(response.status === 503 && result.code === 'configuration_required'){
                area.innerHTML = renderPlatformConfigurationRequired();
                platformUsageLoaded = true;
                return;
            }

            if(!response.ok || !result.success){
                const message = result.error || 'Could not load Cloudflare platform usage.';
                const detail = typeof result.detail === 'string' ? result.detail.trim().slice(0, 600) : '';
                throw new Error(detail && detail !== message ? message + ' — ' + detail : message);
            }

            const workers = result.workers || {};
            const d1 = result.d1 || {};
            const workerToday = workers.today || {};
            const d1Today = (d1.databases || []).reduce(function(total, database){
                total.rowsRead += Number(database?.today?.rowsRead || 0);
                total.rowsWritten += Number(database?.today?.rowsWritten || 0);
                total.queryTimeMs += Number(database?.today?.queryTimeMs || 0);
                total.readQueries += Number(database?.today?.readQueries || 0);
                total.writeQueries += Number(database?.today?.writeQueries || 0);
                return total;
            }, { rowsRead: 0, rowsWritten: 0, queryTimeMs: 0, readQueries: 0, writeQueries: 0 });

            const workerAvailabilityLabel = workers.available
                ? ''
                : 'Metric unavailable — Worker script was not detected';
            const d1AvailabilityLabel = d1.available
                ? ''
                : 'Metric unavailable — no D1 analytics returned';
            const summary = [
                '<div class="admin-usage-summary-grid">',
                    '<div class="admin-usage-summary-card"><span>Worker requests today</span><strong>' + (workers.available ? formatNumber(workerToday.requests) : 'Unavailable') + '</strong><small>' + (workers.available ? 'Cloudflare Functions invocations' : escapeHtml(workerAvailabilityLabel)) + '</small></div>',
                    '<div class="admin-usage-summary-card"><span>Median CPU time today</span><strong>' + (workers.available && workerToday.cpuTimeP50Ms != null ? formatDecimal(workerToday.cpuTimeP50Ms, 3) + ' ms' : 'Unavailable') + '</strong><small>' + (workers.available && workerToday.cpuTimeP99Ms != null ? 'P99: ' + formatDecimal(workerToday.cpuTimeP99Ms, 3) + ' ms per execution' : escapeHtml(workerAvailabilityLabel)) + '</small></div>',
                    '<div class="admin-usage-summary-card"><span>D1 rows read today</span><strong>' + (d1.available ? formatNumber(d1Today.rowsRead) : 'Unavailable') + '</strong><small>' + (d1.available ? formatNumber(d1Today.rowsWritten) + ' rows written · ' + formatNumber(d1Today.readQueries + d1Today.writeQueries) + ' queries' : escapeHtml(d1AvailabilityLabel)) + '</small></div>',
                '</div>'
            ].join('');

            const notes = [
                '<div class="admin-usage-note admin-platform-note"><span>ℹ️</span><div><strong>Cloudflare platform metrics — separate from API Usage</strong><p>Requests count Pages Functions invocations, subrequests count outbound calls from those functions, and CPU time is shown as P50 (median) and P99 per-execution percentiles rather than a summed total. D1 metrics are database-wide, not attributed to each individual signed-in user. Cloudflare retains D1 analytics for up to 31 days; ingestion delay and adaptive sampling can affect reported values.</p></div></div>'
            ].join('');

            let workerContent = '';
            if(workers.available){
                workerContent = [
                    '<div class="admin-platform-section-title"><h5>⚡ Pages Functions</h5><small>Script: ' + escapeHtml(workers.scriptName || 'worth-it-calculator') + '</small></div>',
                    '<div class="admin-platform-periods">',
                        renderWorkerPeriod('Today (UTC)', workers.today),
                        renderWorkerPeriod('This month (UTC)', workers.month),
                        renderWorkerPeriod('Last 30 days', workers.last30Days),
                    '</div>',
                    workers.last30Days?.possiblyTruncated
                        ? '<p class="admin-platform-warning">Cloudflare returned the maximum number of Pages Functions metric rows for the last 30 days. Historical totals may be incomplete; check CLOUDFLARE_PAGES_FUNCTION_SCRIPT_NAME if needed.</p>'
                        : ''
                ].join('');
            }else{
                const candidates = Array.isArray(workers.candidates) ? workers.candidates : [];
                workerContent = [
                    '<div class="admin-platform-warning"><strong>Pages Functions script not detected automatically.</strong><p>Set <code>CLOUDFLARE_PAGES_FUNCTION_SCRIPT_NAME</code> to the exact script name from Cloudflare Pages Functions Metrics.</p>',
                    candidates.length
                        ? '<p>Recently active scripts: ' + candidates.map(item => escapeHtml(item.name)).join(', ') + '</p>'
                        : '<p>No recent Worker script names were returned by Cloudflare.</p>',
                    '</div>'
                ].join('');
            }

            let d1Content = '';
            if(Array.isArray(d1.databases) && d1.databases.length){
                d1Content = d1.databases.map(renderD1Database).join('');
                if(d1.scope === 'multiple-databases' && !d1.lookupAvailable){
                    d1Content += '<p class="admin-platform-warning">More than one D1 database was found, but database names could not be retrieved. Grant D1 Read to the Cloudflare token or set CLOUDFLARE_D1_DATABASE_ID to restrict metrics to CalcaInfo.</p>';
                }else if(d1.scope === 'multiple-databases'){
                    d1Content += '<p class="admin-platform-warning">Metrics are currently shown for multiple databases because none was clearly named for CalcaInfo. Set CLOUDFLARE_D1_DATABASE_ID to scope the data to the exact CalcaInfo database.</p>';
                }
            }else{
                d1Content = '<div class="admin-panel-empty"><span>🗄️</span><strong>No D1 metrics returned</strong><small>Check the Account Analytics Read token permission and database activity.</small></div>';
            }

            area.innerHTML = [
                '<div class="admin-usage-toolbar"><span>Cloudflare platform analytics · Updated ' + escapeHtml(formatPlatformDateTime(result.generatedAt)) + ' UTC</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminPlatformUsage()">↻ Refresh</button></div>',
                summary,
                notes,
                workerContent,
                '<div class="admin-platform-section-title"><h5>🗄️ D1 database usage</h5><small>Read/write operations, rows, query time and storage</small></div>',
                d1Content,
                '<div class="admin-usage-footer">Platform usage data is retrieved live from Cloudflare Analytics. No D1 telemetry table is created. D1 history shown here is limited to the Cloudflare analytics retention window.</div>'
            ].join('');

            platformUsageLoaded = true;
        }catch(error){
            area.innerHTML = '<div class="admin-panel-error"><strong>Could not load Platform Usage</strong><span>' + escapeHtml(error?.message || 'Please try again.') + '</span><button type="button" class="admin-panel-inline-button" onclick="refreshAdminPlatformUsage()">Try again</button></div>';
        }
    }

    async function refreshAdminPlatformUsage(){
        platformUsageLoaded = false;
        await loadPlatformUsage();
    }

    async function updateAdminPanelButton(authEventSession, hasAuthEventSession){
        const updateVersion = ++adminButtonUpdateVersion;
        let admin = false;

        try{
            // Supabase auth events provide the authoritative current session,
            // including null on sign-out. Use getSession only for initial load.
            const session = hasAuthEventSession ? authEventSession : await getSession();
            admin = isAdminSession(session);
        }catch(error){
            admin = false;
        }

        // Ignore any older async read that finished after a newer auth event.
        if(updateVersion !== adminButtonUpdateVersion) return;

        const button = $('adminPanelButton');
        if(button){
            button.style.display = admin ? '' : 'none';
        }

        // The compact phone header is fail-closed and follows the same
        // owner-only check as the original desktop Admin Panel.
        const mobileButton = $('adminPanelMobileButton');
        if(mobileButton){
            mobileButton.classList.toggle('is-admin-visible', admin);
            mobileButton.setAttribute('aria-hidden', admin ? 'false' : 'true');
            mobileButton.tabIndex = admin ? 0 : -1;
            mobileButton.disabled = !admin;
        }

        /*
         * Bugs & Suggestions is a public entry point. Everyone can open the
         * feedback form; sending still requires a valid signed-in session.
         * Reading submitted feedback remains protected by the admin-only panel
         * and its server-side authorization.
         */
        document.querySelectorAll('.feedback-nav-btn, .feedback-trigger').forEach(function(element){
            element.style.display = '';
        });
    }

    window.openAdminPanel = openAdminPanel;
    window.closeAdminPanel = closeAdminPanel;
    window.showAdminSection = showAdminSection;
    window.refreshAdminFeedback = refreshAdminFeedback;
    window.deleteAdminFeedback = deleteAdminFeedback;
    window.refreshAdminUsage = refreshAdminUsage;
    window.refreshAdminPlatformUsage = refreshAdminPlatformUsage;
    window.refreshAdminEconomy = refreshAdminEconomy;
    window.refreshAdminUserReports = refreshAdminUserReports;
    window.refreshAdminModerationHistory = refreshAdminModerationHistory;
    window.revokeWorthItModerationAction = revokeWorthItModerationAction;
    window.moderateWorthItUserReport = moderateWorthItUserReport;
    window.applyWorthItModeration = applyWorthItModeration;
    window.updateWorthItModerationControls = updateWorthItModerationControls;
    window.openAdminFeedback = openAdminPanel;
    window.closeAdminFeedback = closeAdminPanel;
    window.loadAdminFeedback = refreshAdminFeedback;


    document.addEventListener('keydown',function(event){
        if(event.key === 'Escape' && $('adminPanelOverlay')?.classList.contains('open')) closeAdminPanel();
    });

    if(window.supabaseClient?.auth){
        window.supabaseClient.auth.onAuthStateChange(function(_event, session){ updateAdminPanelButton(session, true); });
    }

    updateAdminPanelButton();
})();
