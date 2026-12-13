/* End-to-end test: drives the real page through its DOM with a local store. Results go to <pre id="selftest">. */
(async function () {
  var T = window.__till, out = [], pass = 0, fail = 0;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function ok(name, cond, extra) { if (cond) pass++; else fail++; out.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + (extra === undefined ? '' : JSON.stringify(extra)))); }
  function txt(s) { var e = $(s); return e ? e.textContent : null; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function type(sel, v) { var e = $(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
  function itemBtn(name) { return $$('.item').filter(function (b) { return b.querySelector('.n').textContent === name; })[0]; }
  async function addItem(name, cat, price, cost) {
    T.setView('menu'); $('#add-item').click();
    type('#f-name', name); type('#f-cat', cat); type('#f-price', price); type('#f-cost', cost);
    $('#f-save').click(); await tick(); await tick();
  }
  try {
    try { localStorage.removeItem('cn-till-v1'); localStorage.removeItem('cn-till-cart'); } catch (e) {}
    T.state.cart = {};
    T.start(T.LocalStore(), null);
    await tick();

    // 1. empty state
    ok('local mode banner shown', $('#local-banner').hidden === false);
    ok('sell shows empty menu state', /No items on the menu yet/.test(txt('#view-sell')));
    ok('save disabled with empty cart', $('#save-order').disabled === true);

    // 2. menu validation + adding items
    T.setView('menu'); $('#add-item').click(); $('#f-save').click(); await tick();
    ok('menu form rejects empty name', /Enter the item name/.test(txt('#form-err') || ''));
    type('#f-name', 'Bad'); type('#f-price', 'abc'); $('#f-save').click(); await tick();
    ok('menu form rejects non-numeric price', /selling price/.test(txt('#form-err') || ''));
    type('#f-price', '5'); type('#f-cost', '-1'); $('#f-save').click(); await tick();
    ok('menu form rejects negative cost', /cost in RM/.test(txt('#form-err') || ''));
    await addItem('Prawn Rolls', 'Rolls', '12', '6.50');
    await addItem('Creamy Teh Ais', 'Drinks', '2.30', '0.80');
    await addItem('Cloud Cake', 'Dessert', '15', '');
    ok('three items in menu table', $$('#menu-table tbody tr').length === 3, $$('#menu-table tbody tr').length);
    ok('profit each shown for costed item', /RM5\.50/.test(txt('#menu-table')));
    ok('missing cost shown as Not set', /Not set/.test(txt('#menu-table')));

    // 3. order 1: cash, with change
    T.setView('sell');
    ok('three item buttons', $$('.item').length === 3, $$('.item').length);
    $$('.chip').filter(function (c) { return c.textContent === 'Drinks'; })[0].click();
    ok('category filter narrows grid', $$('.item').length === 1);
    $$('.chip').filter(function (c) { return c.textContent === 'All'; })[0].click();
    itemBtn('Prawn Rolls').click(); itemBtn('Prawn Rolls').click(); itemBtn('Creamy Teh Ais').click(); itemBtn('Creamy Teh Ais').click(); itemBtn('Creamy Teh Ais').click(); itemBtn('Creamy Teh Ais').click();
    ok('cart total 2x12 + 4x2.30 = RM33.20', txt('#cart-total') === 'RM33.20', txt('#cart-total'));
    $$('.step button').filter(function (b) { return b.getAttribute('aria-label') === 'One less Creamy Teh Ais'; })[0].click();
    ok('minus button: total 2x12 + 3x2.30 = RM30.90 (no float drift)', txt('#cart-total') === 'RM30.90', txt('#cart-total'));
    ok('save disabled until payment chosen', $('#save-order').disabled === true);
    $('[data-pay="cash"]').click();
    ok('tender options exclude amounts below total', $$('.tender button').every(function (b) { return Number(b.getAttribute('data-tender')) >= 3090; }));
    $('[data-tender="5000"]').click();
    ok('change for RM50 is RM19.10', /RM19\.10/.test(txt('#change') || ''), txt('#change'));
    ok('save enabled', $('#save-order').disabled === false);
    $('#save-order').click(); await tick(); await tick();
    ok('cart cleared after save', txt('#cart-total') === 'RM0.00' && $('#save-order').disabled === true);
    ok('saved toast shown', /Order saved · RM30\.90 · Cash/.test(txt('#toast-host')), txt('#toast-host'));

    // 4. order 2: QR, item without cost
    itemBtn('Cloud Cake').click(); itemBtn('Prawn Rolls').click(); $('[data-pay="qr"]').click();
    ok('no tender row for QR', !$('.tender'));
    $('#save-order').click(); await tick(); await tick();

    // 5. daily profit view
    T.setView('day'); await tick();
    ok('day sales = 30.90 + 27.00 = RM57.90', txt('#day-sales') === 'RM57.90', txt('#day-sales'));
    ok('day cost = 2x6.50 + 3x0.80 + 6.50 = RM21.90', txt('#day-cost') === 'RM21.90', txt('#day-cost'));
    ok('day profit = RM36.00', txt('#day-profit') === 'RM36.00', txt('#day-profit'));
    ok('day order count 2', txt('#day-count') === '2', txt('#day-count'));
    ok('cash split RM30.90', txt('#day-cash') === 'RM30.90', txt('#day-cash'));
    ok('qr split RM27.00', txt('#day-qr') === 'RM27.00', txt('#day-qr'));
    ok('missing cost warning shown', !!$('#cost-warning'));
    ok('two order rows', $$('#orders-table tbody tr').length === 2);

    // 6. cancel and restore
    var qrRow = $$('#orders-table tbody tr').filter(function (r) { return /QR/.test(r.textContent); })[0];
    ok('saved order row has a labelled bin button', /^Cancel order of RM/.test(qrRow.querySelector('button').getAttribute('aria-label')) && !!qrRow.querySelector('button svg'));
    qrRow.querySelector('button').click(); await tick();
    ok('cancel asks for a reason first (nothing cancelled yet)', $$('#orders-table [data-reason]').length === 4 && txt('#day-sales') === 'RM57.90', $$('#orders-table [data-reason]').length);
    $$('#orders-table [data-reason]').filter(function (b) { return b.textContent === 'Refund given'; })[0].click(); await tick(); await tick();
    ok('cancel reason shown on the row', /Refund given/.test(txt('#orders-table tbody tr.voided') || ''), txt('#orders-table'));
    ok('after cancel: sales RM30.90', txt('#day-sales') === 'RM30.90', txt('#day-sales'));
    ok('after cancel: count 1, qr RM0.00', txt('#day-count') === '1' && txt('#day-qr') === 'RM0.00');
    ok('cancelled row kept and marked', $$('#orders-table tbody tr.voided').length === 1);
    $$('#orders-table tbody tr.voided')[0].querySelector('button').click(); await tick(); await tick();
    ok('after restore: sales RM57.90', txt('#day-sales') === 'RM57.90', txt('#day-sales'));

    // 7. price change affects new orders only
    T.setView('menu');
    $$('#menu-table tbody tr').filter(function (r) { return /Prawn Rolls/.test(r.textContent); })[0].querySelector('button').click();
    ok('edit form prefilled', $('#f-price').value === '12.00' && $('#f-cost').value === '6.50');
    type('#f-price', '13'); $('#f-save').click(); await tick(); await tick();
    T.setView('sell'); itemBtn('Prawn Rolls').click();
    ok('new price used in cart', txt('#cart-total') === 'RM13.00', txt('#cart-total'));
    $('#clear-order').click();
    ok('clear order empties cart', txt('#cart-total') === 'RM0.00');
    T.setView('day'); await tick();
    ok('past orders keep old price (sales still RM57.90)', txt('#day-sales') === 'RM57.90', txt('#day-sales'));

    // 8. hide item
    T.setView('menu');
    $$('#menu-table tbody tr').filter(function (r) { return /Cloud Cake/.test(r.textContent); })[0].querySelectorAll('button')[1].click(); await tick();
    T.setView('sell');
    ok('hidden item not sellable', $$('.item').length === 2, $$('.item').length);

    // 9. another day is empty; today still intact
    T.setView('day'); $$('.dayhead button')[0].click(); await tick();
    ok('previous day shows no orders', txt('#day-sales') === 'RM0.00' && /No orders saved/.test(txt('#view-day')));
    $$('.dayhead button').filter(function (b) { return b.textContent === 'Today'; })[0].click(); await tick();
    ok('back to today', txt('#day-sales') === 'RM57.90');

    // 10. excel export: build, write, read back
    T.setView('export'); await tick(); await tick();
    ok('export preview count 2', txt('#ex-count') === '2', txt('#ex-count'));
    ok('export preview profit RM36.00', txt('#ex-profit') === 'RM36.00', txt('#ex-profit'));
    var built = await T.loadExport();
    var bytes = XLSX.write(built.wb, { bookType: 'xlsx', type: 'array' });
    var wb2 = XLSX.read(bytes, { type: 'array' });
    ok('xlsx has five sheets', wb2.SheetNames.join('|') === 'Daily summary|Orders|Items sold|By item|Spending', wb2.SheetNames);
    var ordersRows = XLSX.utils.sheet_to_json(wb2.Sheets['Orders']);
    var lineRows = XLSX.utils.sheet_to_json(wb2.Sheets['Items sold']);
    var daily = XLSX.utils.sheet_to_json(wb2.Sheets['Daily summary']);
    var byItem = XLSX.utils.sheet_to_json(wb2.Sheets['By item']);
    ok('orders sheet has 2 rows', ordersRows.length === 2, ordersRows.length);
    ok('items sold sheet has 4 rows', lineRows.length === 4, lineRows.length);
    var cashRow = ordersRows.filter(function (r) { return r['Payment'] === 'Cash'; })[0];
    ok('cash order row: sales 30.9, cost 15.4, profit 15.5, change 19.1', cashRow && cashRow['Sales (RM)'] === 30.9 && cashRow['Cost (RM)'] === 15.4 && cashRow['Profit (RM)'] === 15.5 && cashRow['Change (RM)'] === 19.1, cashRow);
    ok('daily summary day row sales 57.9 profit 36', daily[0]['Sales (RM)'] === 57.9 && daily[0]['Profit (RM)'] === 36 && daily[0]['Cash (RM)'] === 30.9 && daily[0]['QR (RM)'] === 27, daily[0]);
    ok('daily summary has Total row', daily[daily.length - 1]['Date'] === 'Total' && daily[daily.length - 1]['Sales (RM)'] === 57.9);
    var pr = byItem.filter(function (r) { return r['Item'] === 'Prawn Rolls'; })[0];
    ok('by item: Prawn Rolls qty 3 sales 36', pr && pr['Qty sold'] === 3 && pr['Sales (RM)'] === 36, pr);
    var cc = byItem.filter(function (r) { return r['Item'] === 'Cloud Cake'; })[0];
    ok('by item flags missing cost', cc && cc['Cost set?'] === 'No', cc);
    ok('xlsx file is non-trivial', bytes.byteLength > 2000, bytes.byteLength);

    // 11. cancelled orders in export
    var k = T.dayKey(new Date()), id = Object.keys(T.state.dayOrders)[0];
    await T.setVoid(k, id, true);
    var built2 = await T.loadExport();
    var rows2 = XLSX.utils.sheet_to_json(built2.wb.Sheets['Orders']);
    ok('export keeps cancelled order with status', rows2.length === 2 && rows2.filter(function (r) { return r['Status'] === 'Voided'; }).length === 1);
    ok('export summary excludes cancelled order', built2.summary.count === 1);
    await T.setVoid(k, id, false);

    // 12. date range guard
    T.state.exFrom = '2026-12-31'; T.state.exTo = '2026-01-01';
    var none = await T.loadExport();
    ok('reversed date range refused', none === null && /start date is after/.test(txt('#view-export')));

    // 13. persistence: a fresh store reads everything back
    var fresh = T.LocalStore(), days = await fresh.listDays();
    var s = T.summarize(days[k]);
    ok('data persists for a fresh store', s.count === 2 && s.sales === 5790 && s.profit === 3600, s);

    // 14. failed save keeps the order in the cart
    var broken = T.LocalStore(); broken.putOrder = function () { return Promise.reject({ code: 'unavailable' }); };
    T.start(broken, null); await tick();
    T.setView('sell'); itemBtn('Prawn Rolls').click(); $('[data-pay="qr"]').click(); $('#save-order').click(); await tick(); await tick();
    ok('failed save keeps cart and shows error', txt('#cart-total') === 'RM13.00' && /Order not saved/.test(txt('#toast-host')), txt('#toast-host'));
    ok('save button usable again after failure', $('#save-order').disabled === false);

    // 15. money parsing
    ok('toSen parses and rejects', T.toSen('12') === 1200 && T.toSen('6.5') === 650 && T.toSen('RM 2.30') === 230 && T.toSen('') === null && isNaN(T.toSen('1.234')) && isNaN(T.toSen('-3')));

    // 16. custom cash amount
    var good = T.LocalStore(); T.start(good, null); await tick();
    T.setView('sell'); if ($('#clear-order')) $('#clear-order').click();
    itemBtn('Prawn Rolls').click(); itemBtn('Prawn Rolls').click(); itemBtn('Prawn Rolls').click(); itemBtn('Creamy Teh Ais').click();
    $('[aria-label="Remove Prawn Rolls"]').click();
    ok('bin removes the whole line at once and leaves the rest', txt('#cart-total') === 'RM2.30' && !/Prawn Rolls/.test(txt('.lines')), txt('#cart-total'));
    $('[aria-label="Remove Creamy Teh Ais"]').click();
    ok('removing the last line empties the order', txt('#cart-total') === 'RM0.00' && $('#save-order').disabled === true, txt('#cart-total'));
    itemBtn('Prawn Rolls').click(); $('[data-pay="cash"]').click();
    type('#tender-custom', '20');
    ok('custom amount RM20 gives change RM7.00', /RM7\.00/.test(txt('#change')) && T.state.tendered === 2000, txt('#change'));
    ok('custom field keeps focusable element in place', !!$('#tender-custom') && $('#tender-custom').value === '20');
    type('#tender-custom', '5');
    ok('short custom amount blocks save', /RM8\.00 short/.test(txt('#change')) && $('#save-order').disabled === true, txt('#change'));
    type('#tender-custom', 'abc');
    ok('non-numeric custom amount blocks save', /Enter an amount/.test(txt('#change')) && $('#save-order').disabled === true, txt('#change'));
    type('#tender-custom', '');
    ok('clearing custom amount re-enables save', $('#save-order').disabled === false && T.state.tendered === null);
    type('#tender-custom', '13.50');
    ok('custom RM13.50 gives change RM0.50', /RM0\.50/.test(txt('#change')), txt('#change'));
    $('#save-order').click(); await tick(); await tick();
    var dd = await good.listDays(), saved16 = Object.keys(dd[k]).map(function (i) { return dd[k][i]; }).filter(function (o) { return o.tendered === 1350; });
    ok('custom amount stored on the order', saved16.length === 1 && saved16[0].total === 1300, saved16);

    // 17. backup and restore
    var snap = await good.exportAll(), before = T.summarize(snap.days[k]);
    try { localStorage.removeItem('cn-till-v1'); } catch (e) {}
    var empty = T.LocalStore(); T.start(empty, null); await tick();
    ok('device is empty before restore', Object.keys(await empty.listDays()).length === 0);
    ok('garbage file refused', (await T.restoreBackup('not json')) === false);
    ok('wrong-shape file refused', (await T.restoreBackup('{"foo":1}')) === false);
    ok('restore succeeds', (await T.restoreBackup(JSON.stringify({ app: 'creme-noire-till', version: 1, menu: snap.menu, days: snap.days }))) === true);
    var after = T.summarize((await empty.listDays())[k]);
    ok('restored totals match the backup', after.count === before.count && after.sales === before.sales && after.profit === before.profit, [before.sales, after.sales]);
    T.setView('export'); await tick(); await tick();
    ok('backup panel shown for on-device store', !!$('#backup-panel'));

    // 18. IndexedDB store
    await new Promise(function (r) { var q = indexedDB.deleteDatabase('cn-till'); q.onsuccess = q.onerror = q.onblocked = function () { r(); }; });
    var idb = T.IdbStore(); await idb.ready;
    await idb.saveMenuItem('x', { name: 'X', price: 100, cost: null, cat: 'A', active: true, sort: 1 });
    await idb.putOrder('2026-01-02', 'o1', { id: 'o1', ts: 1, items: [{ id: 'x', name: 'X', qty: 2, price: 100, cost: null }], total: 200, cost: 0, costMissing: true, pay: 'qr', tendered: null, voided: false });
    await idb.putOrder('2026-01-02', 'o2', { id: 'o2', ts: 2, items: [{ id: 'x', name: 'X', qty: 1, price: 100, cost: null }], total: 100, cost: 0, costMissing: true, pay: 'cash', tendered: 100, voided: false });
    await idb.patchOrder('2026-01-02', 'o2', { voided: true });
    var idb2 = T.IdbStore(); await idb2.ready;
    var d2 = await idb2.listDays(), s2 = T.summarize(d2['2026-01-02'] || {});
    ok('IndexedDB store persists orders across reopen', s2.count === 1 && s2.voided === 1 && s2.sales === 200, s2);
    var seenMenu = null; idb2.subscribeMenu(function (m) { seenMenu = m; }); await idb2.ready; await tick();
    ok('IndexedDB store persists the menu', seenMenu && seenMenu.x && seenMenu.x.name === 'X', seenMenu);
    var nImp = await idb2.importAll({ menu: {}, days: { '2026-01-03': { o9: { id: 'o9', ts: 9, items: [], total: 0, cost: 0, pay: 'qr', voided: false } } } });
    var idb3 = T.IdbStore(); await idb3.ready;
    ok('IndexedDB import merges without deleting', nImp === 1 && Object.keys(await idb3.listDays()).length === 2);
    var patchFail = false; try { await idb3.patchOrder('2026-01-02', 'nope', { voided: true }); } catch (e) { patchFail = true; }
    ok('patching a missing order is refused', patchFail);

    // 19. starter menu loads on a first run
    try { localStorage.removeItem('cn-till-v1'); } catch (e) {}
    window.__TILL_DEFAULT_MENU__ = { a: { name: 'Seed A', price: 500, cost: null, cat: 'S', active: true, sort: 1 }, b: { name: 'Seed B', price: 700, cost: null, cat: 'S', active: true, sort: 2 } };
    T.start(T.LocalStore(), null); await tick(); await tick(); await tick();
    T.setView('sell');
    ok('starter menu seeded on empty device', $$('.item').length === 2 && !!itemBtn('Seed A'), $$('.item').length);
    ok('first run records the menu revision', localStorage.getItem('cn-till-menu-rev') === '0');

    // 19b. a published menu update reaches a device that already has a menu, once, without undoing hand edits
    window.__TILL_DEFAULT_MENU__.c = { name: 'Seed C', price: 900, cost: null, cat: 'S', active: true, sort: 3 };
    window.__TILL_MENU_REV__ = 5;
    window.__TILL_MENU_PATCH__ = [{ id: 'a', was: { price: 500 }, now: { price: 450, name: 'Seed A2' } }, { id: 'b', was: { price: 999 }, now: { price: 100 } }, { id: 'c', add: true }];
    var s19 = T.LocalStore(); T.start(s19, null);
    for (var w19 = 0; w19 < 20 && localStorage.getItem('cn-till-menu-rev') !== '5'; w19++) await tick();
    await tick(); await tick();
    var m19 = T.state.menu;
    ok('menu update changes an untouched item', m19.a.price === 450 && m19.a.name === 'Seed A2', m19.a);
    ok('menu update leaves a hand-changed item alone', m19.b.price === 700, m19.b);
    ok('menu update adds the new item', !!m19.c && m19.c.price === 900);
    ok('menu update is recorded', localStorage.getItem('cn-till-menu-rev') === '5');
    await s19.saveMenuItem('a', { name: 'Mine', price: 500, cost: null, cat: 'S', active: true, sort: 1 });
    T.start(T.LocalStore(), null); await tick(); await tick(); await tick();
    ok('menu update is not applied a second time', T.state.menu.a.name === 'Mine' && T.state.menu.a.price === 500, T.state.menu.a);
    delete window.__TILL_DEFAULT_MENU__; delete window.__TILL_MENU_REV__; delete window.__TILL_MENU_PATCH__;
    try { localStorage.removeItem('cn-till-menu-rev'); } catch (e) {}

    // 20. dashboard and spending log
    try { localStorage.removeItem('cn-till-v1'); } catch (e) {}
    var ds = T.LocalStore();
    await ds.saveMenuItem('r1', { name: 'Roll A', cat: 'Rolls', price: 1000, cost: 400, active: true, sort: 1 });
    await ds.saveMenuItem('d1', { name: 'Tea', cat: 'Drinks', price: 300, cost: 100, active: true, sort: 2 });
    var tk = T.dayKey(new Date()), yd = new Date(); yd.setDate(yd.getDate() - 1); var yk = T.dayKey(yd);
    await ds.putOrder(tk, 'a', { id: 'a', ts: Date.now(), items: [{ id: 'r1', name: 'Roll A', qty: 3, price: 1000, cost: 400 }, { id: 'd1', name: 'Tea', qty: 2, price: 300, cost: 100 }], total: 3600, cost: 1400, costMissing: false, pay: 'cash', tendered: null, voided: false });
    await ds.putOrder(yk, 'b', { id: 'b', ts: Date.now() - 86400000, items: [{ id: 'r1', name: 'Roll A', qty: 1, price: 1000, cost: 400 }], total: 1000, cost: 400, costMissing: false, pay: 'qr', tendered: null, voided: false });
    await ds.putOrder(yk, 'c', { id: 'c', ts: Date.now() - 86000000, items: [{ id: 'r1', name: 'Roll A', qty: 9, price: 1000, cost: 400 }], total: 9000, cost: 3600, costMissing: false, pay: 'qr', tendered: null, voided: true });
    T.start(ds, null); await tick();
    T.setView('dash'); await tick(); await tick(); await tick();
    ok('dashboard sales RM46.00 (cancelled order left out)', txt('#dash-sales') === 'RM46.00', txt('#dash-sales'));
    ok('dashboard profit after item costs RM28.00', txt('#dash-profit') === 'RM28.00', txt('#dash-profit'));
    ok('no spending yet: gain RM46.00', txt('#dash-net') === 'RM46.00' && /Gain of RM46\.00/.test(txt('#dash-verdict')), txt('#dash-verdict'));
    ok('pie has one slice per group sold', $$('#view-dash path[data-part]').length === 2, $$('#view-dash path[data-part]').length);
    ok('legend shows names and shares', /Rolls/.test(txt('#pie-legend')) && /87%/.test(txt('#pie-legend')) && /Drinks/.test(txt('#pie-legend')) && /13%/.test(txt('#pie-legend')), txt('#pie-legend'));
    $$('#view-dash path[data-part]')[0].dispatchEvent(new Event('click'));
    ok('tapping a slice shows its figure', txt('#pie-readout') === 'Rolls: RM40.00, 87% of sales', txt('#pie-readout'));
    ok('one bar slot per day for 7 days', $$('#view-dash rect[data-day]').length === 7, $$('#view-dash rect[data-day]').length);
    $$('#view-dash rect[data-day]').filter(function (r) { return r.getAttribute('data-day') === tk; })[0].dispatchEvent(new Event('click'));
    ok('tapping a day shows its sales', /RM36\.00 from 1 order$/.test(txt('#bar-readout')), txt('#bar-readout'));
    ok('best sellers lead with Roll A', /Roll A/.test($('#best-list .meter').textContent) && /4 sold · RM40\.00/.test($('#best-list .meter').textContent), $('#best-list .meter').textContent);
    $('#x-add').click(); await tick();
    ok('spending needs a description', /spent on/.test(txt('#x-err') || ''), txt('#x-err'));
    type('#x-note', 'Prawns'); type('#x-amount', 'abc'); $('#x-add').click(); await tick();
    ok('spending rejects a bad amount', /amount spent/.test(txt('#x-err') || ''), txt('#x-err'));
    ok('spending form keeps what was typed', $('#x-note').value === 'Prawns');
    type('#x-amount', '60'); $('#x-add').click(); await tick(); await tick(); await tick();
    ok('spending RM60 turns the period into a RM14.00 loss', txt('#dash-spent') === 'RM60.00' && txt('#dash-net') === 'RM14.00' && /Loss of RM14\.00/.test(txt('#dash-verdict')), [txt('#dash-spent'), txt('#dash-net'), txt('#dash-verdict')]);
    ok('tile is labelled Loss', /^Loss/.test($('#dash-net').parentNode.textContent));
    ok('spending entry listed', $$('#exp-table tbody tr').length === 1 && /Prawns/.test(txt('#exp-table')));
    ok('spending row has a labelled bin button', /^Remove spending of RM60\.00 on Prawns$/.test($('#exp-table tbody button').getAttribute('aria-label')) && !!$('#exp-table tbody button svg'));
    $('#exp-table tbody button').click(); await tick(); await tick(); await tick();
    ok('removed spending no longer counts', txt('#dash-spent') === 'RM0.00', txt('#dash-spent'));
    $('#toast-host button').click(); await tick(); await tick(); await tick();
    ok('undo restores the spending entry', txt('#dash-spent') === 'RM60.00', txt('#dash-spent'));
    $('[data-preset="d30"]').click();
    ok('last 30 days shows 30 day slots', $$('#view-dash rect[data-day]').length === 30, $$('#view-dash rect[data-day]').length);
    T.state.exFrom = yk; T.state.exTo = tk;
    var b20 = await T.loadExport(), sp = XLSX.utils.sheet_to_json(XLSX.read(XLSX.write(b20.wb, { bookType: 'xlsx', type: 'array' }), { type: 'array' }).Sheets['Spending']);
    ok('export has the spending sheet with gain or loss', sp.length === 4 && sp[0]['Spent on'] === 'Prawns' && sp[0]['Amount (RM)'] === 60 && sp[3]['Date'] === 'Loss' && sp[3]['Amount (RM)'] === 14, sp);
    var bk = await ds.exportAll();
    ok('backup includes spending', Object.keys(bk.expenses || {}).length === 1);
    var ix = T.IdbStore(); await ix.ready; await ix.saveExpense('e1', { date: tk, note: 'Gas', amount: 2500, ts: 1 });
    var ix2 = T.IdbStore(); await ix2.ready;
    ok('IndexedDB store keeps spending across reopen', ((await ix2.listExpenses()).e1 || {}).amount === 2500);

    // 21. spending types, average order, busiest hours, add-on rate, cost warning
    $('[data-preset="d7"]').click(); await tick();
    ok('average order RM23.00 (RM46 over 2 orders)', txt('#dash-avg') === 'RM23.00', txt('#dash-avg'));
    ok('busiest hours listed', $$('#hours-list .meter').length >= 1 && /order/.test(txt('#hours-list')), txt('#hours-list'));
    ok('add-on rate shown', /Add-ons went with 0 of 2 orders \(0%\)/.test(txt('#addon-rate') || ''), txt('#addon-rate'));
    ok('no cost warning when every item has a cost', !$('#dash-cost-warning'));
    ok('first spending entry defaulted to Ingredients', /Ingredients/.test(txt('#exp-table')) && /Ingredients/.test(txt('#type-list')), txt('#type-list'));
    $('#x-cat').value = 'Equipment (one-off)'; $('#x-cat').dispatchEvent(new Event('change', { bubbles: true }));
    type('#x-note', 'Fryer'); type('#x-amount', '100'); $('#x-add').click(); await tick(); await tick(); await tick();
    ok('equipment entry counted in money spent', txt('#dash-spent') === 'RM160.00', txt('#dash-spent'));
    ok('equipment called out separately', /one-off equipment \(RM100\.00\)/.test(txt('#dash-equip') || '') && /loss of RM14\.00/.test(txt('#dash-equip') || ''), txt('#dash-equip'));
    ok('spending by type lists both types', $$('#type-list .meter').length === 2, $$('#type-list .meter').length);
    var b21 = await T.loadExport(), sp21 = XLSX.utils.sheet_to_json(b21.wb.Sheets['Spending']);
    ok('export spending has Type and the equipment line', sp21.some(function (r) { return r['Type'] === 'Equipment (one-off)' && r['Spent on'] === 'Fryer'; }) && /without one-off equipment/.test(sp21[sp21.length - 1]['Date']), sp21);

    // 22. extra charge, sold out, order for an earlier day
    T.setView('sell'); if ($('#clear-order')) $('#clear-order').click();
    $('#extra-open').click(); $('#extra-add').click();
    ok('extra charge needs a name', /what the charge is for/.test(txt('#extra-err') || ''), txt('#extra-err'));
    type('#extra-name', 'Delivery'); type('#extra-amount', 'x'); $('#extra-add').click();
    ok('extra charge needs an amount', /amount in RM/.test(txt('#extra-err') || ''), txt('#extra-err'));
    type('#extra-amount', '5'); $('#extra-add').click();
    itemBtn('Tea').click();
    ok('extra charge added to the order total', txt('#cart-total') === 'RM8.00' && /Delivery/.test(txt('.lines')), txt('#cart-total'));
    $('#soldout-mode').click(); itemBtn('Roll A').click(); await tick(); $('#soldout-mode').click();
    ok('item marked sold out', /Sold out/.test(itemBtn('Roll A').textContent), itemBtn('Roll A').textContent);
    itemBtn('Roll A').click();
    ok('sold-out item cannot be added', txt('#cart-total') === 'RM8.00', txt('#cart-total'));
    var yStore = (await ds.listDays())[yk], yBefore = T.summarize(yStore).sales;
    $('#late-open').click(); $('#order-day').value = yk; $('#order-day').dispatchEvent(new Event('change', { bubbles: true }));
    ok('earlier-day note shown', !!$('#late-note') && /Saving to/.test(txt('#late-note')), txt('#late-note'));
    $('[data-pay="qr"]').click(); $('#save-order').click(); await tick(); await tick();
    var dl = await ds.listDays(), late = Object.keys(dl[yk]).map(function (i) { return dl[yk][i]; }).filter(function (o) { return o.backdated; });
    ok('order saved under the earlier day', late.length === 1 && late[0].total === 800 && T.dayKey(new Date(late[0].ts)) === yk && T.summarize(dl[yk]).sales === yBefore + 800, late);
    ok('extra charge stored as its own line in group Other', late[0].items.some(function (l) { return l.name === 'Delivery' && l.price === 500 && l.cat === 'Other'; }), late[0].items);
    ok('lines store their group', late[0].items.some(function (l) { return l.name === 'Tea' && l.cat === 'Drinks'; }));
    ok('till stays on the earlier day until told', !!$('#late-note'));
    $('#late-off').click();
    ok('back to today clears the note', !$('#late-note'));
    await ds.saveMenuItem('d1', { cat: 'Moved' });
    var stt = T.dashStats(await ds.listDays(), {}, (await ds.exportAll()).menu, yk, tk);
    ok('past sales keep their group after the item moves', stt.parts.some(function (p) { return p.name === 'Drinks' && p.sales === 300; }) && stt.parts.some(function (p) { return p.name === 'Other' && p.sales === 500; }), stt.parts);
    T.setView('dash'); await tick(); await tick(); await tick();
    ok('cost warning appears once an uncosted line is sold', /1 item sold had no cost/.test(txt('#dash-cost-warning') || ''), txt('#dash-cost-warning'));

    // 23. cash drawer check
    T.setView('day'); await tick();
    ok('cash panel shown', !!$('#cash-panel') && !$('#cash-result'));
    $('#c-save').click(); await tick();
    ok('cash count needs the counted amount', /cash you counted/.test(txt('#c-err') || ''), txt('#c-err'));
    type('#c-float', '50'); type('#c-counted', '80'); $('#c-save').click(); await tick(); await tick();
    ok('drawer short by RM6.00 (float 50 + cash 36 = 86, counted 80)', txt('#cash-result') === 'Short by RM6.00', txt('#cash-result'));
    type('#c-counted', '86'); $('#c-save').click(); await tick(); await tick();
    ok('drawer matches at RM86.00', txt('#cash-result') === 'Drawer matches', txt('#cash-result'));
    ok('cash count does not change sales or the order count', txt('#day-sales') === 'RM36.00' && txt('#day-count') === '1', [txt('#day-sales'), txt('#day-count')]);
    type('#c-counted', '90'); $('#c-save').click(); await tick(); await tick();
    var b23 = await T.loadExport(), d23 = XLSX.utils.sheet_to_json(b23.wb.Sheets['Daily summary']).filter(function (r) { return r['Date'] === tk; })[0];
    ok('export daily summary carries the cash count', d23 && d23['Cash counted (RM)'] === 90 && d23['Cash difference (RM)'] === 4, d23);
    var o23 = XLSX.utils.sheet_to_json(b23.wb.Sheets['Orders']);
    ok('export marks the order entered later', o23.filter(function (r) { return r['Entered later'] === 'Yes'; }).length === 1 && o23.length === 4, o23.length);
    var bk23 = await ds.exportAll(); try { localStorage.removeItem('cn-till-v1'); } catch (e) {}
    var r23 = T.LocalStore(), n23 = await r23.importAll(bk23);
    ok('backup restore keeps the cash count and counts only real orders', n23 === 4 && ((await r23.listDays())[tk]._count || {}).counted === 9000, n23);

    // 24. backup reminder
    try { localStorage.removeItem('cn-till-backup-at'); } catch (e) {}
    T.start(r23, null); await tick(); await tick();
    ok('reminder shown when orders exist and no backup was made', $('#backup-banner').hidden === false && /No backup has been made yet/.test(txt('#backup-banner')), txt('#backup-banner'));
    localStorage.setItem('cn-till-backup-at', String(Date.now() - 5 * 86400000)); T.renderBackupBanner();
    ok('reminder says how old the last backup is', /last backup was 5 days ago/.test(txt('#backup-banner')), txt('#backup-banner'));
    localStorage.setItem('cn-till-backup-at', String(Date.now())); T.renderBackupBanner();
    ok('no reminder after a recent backup', $('#backup-banner').hidden === true);
    T.setView('export'); await tick(); await tick();
    ok('export shows when the last backup was made', /^Last backup: /.test(txt('#backup-last') || ''), txt('#backup-last'));
    ok('export hint names five sheets', /five sheets/.test(txt('#ex-hint') || ''));
    try { localStorage.removeItem('cn-till-v1'); localStorage.removeItem('cn-till-backup-at'); } catch (e) {}
    var e24 = T.LocalStore(); T.start(e24, null); await tick(); await tick();
    ok('no reminder on a device with no orders', $('#backup-banner').hidden === true);

    // 25. left open past midnight
    T.setView('day'); T.setToday(yk); T.state.day = yk; T.state.exp.date = yk;
    ok('date moves on after midnight', T.rollDay() === true && T.state.day === tk && T.state.exp.date === tk, [T.state.day, T.state.exp.date]);
    ok('nothing changes when the date is already right', T.rollDay() === false);
    await e24.saveExpense('only', { date: tk, cat: 'Packaging', note: 'Boxes', amount: 1200, ts: 1 });
    T.state.exFrom = tk; T.state.exTo = tk;
    var b25 = await T.loadExport();
    ok('a period with spending but no orders can still be exported', b25.orders === 0 && b25.spendCount === 1, [b25.orders, b25.spendCount]);

    // 27. dashboard: filter by chosen dates
    var s27 = T.LocalStore();
    await s27.putOrder('2026-03-10', 'p1', { id: 'p1', ts: new Date(2026, 2, 10, 12).getTime(), items: [{ id: 'q', name: 'Old Roll', qty: 2, price: 1000, cost: 400, cat: 'Rolls' }], total: 2000, cost: 800, pay: 'cash', voided: false });
    await s27.putOrder('2026-03-12', 'p2', { id: 'p2', ts: new Date(2026, 2, 12, 12).getTime(), items: [{ id: 'q', name: 'Old Roll', qty: 1, price: 1000, cost: 400, cat: 'Rolls' }], total: 1000, cost: 400, pay: 'qr', voided: false });
    await s27.saveExpense('old', { date: '2026-03-10', cat: 'Packaging', note: 'Old boxes', amount: 500, ts: 2 });
    T.start(s27, null); T.setView('dash'); await T.loadDash(); await tick();
    ok('dashboard has From and To date fields set to the shown range', !!$('#dash-from') && $('#dash-to').value === tk, [$('#dash-from') && $('#dash-from').value]);
    var setDate = function (sel, v) { var el = $(sel); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    setDate('#dash-from', '2026-03-10'); setDate('#dash-to', '2026-03-10'); await tick();
    ok('one chosen day shows only that day', txt('#dash-sales') === 'RM20.00' && txt('#dash-spent') === 'RM5.00', [txt('#dash-sales'), txt('#dash-spent')]);
    ok('quick buttons are switched off for chosen dates', $$('#view-dash [data-preset][aria-pressed="true"]').length === 0);
    setDate('#dash-to', '2026-03-12'); await tick();
    ok('chosen range adds up both days', txt('#dash-sales') === 'RM30.00' && /10 March 2026 to .*12 March 2026/.test(txt('#dash-range')), [txt('#dash-sales'), txt('#dash-range')]);
    setDate('#dash-from', '2026-03-20'); await tick();
    ok('From after To is refused with a message', !!$('#dash-range-err') && !$('#dash-sales') && $('#dash-from').value === '2026-03-20');
    $('#view-dash [data-preset="d7"]').click(); await tick();
    ok('quick button returns to the last 7 days', $('#dash-to').value === tk && !$('#dash-range-err') && $('#view-dash [data-preset="d7"]').getAttribute('aria-pressed') === 'true');

    // 28. stock: entered in the Stock tab, counted down by orders, sold out at 0
    try { localStorage.removeItem('cn-till-v1'); localStorage.removeItem('cn-till-cart'); } catch (e) {}
    var s28 = T.LocalStore();
    await s28.saveMenuItem('r1', { name: 'Stock Roll', cat: 'Rolls', price: 1000, cost: 400, active: true, sort: 1 });
    await s28.saveMenuItem('r2', { name: 'Free Tea', cat: 'Drinks', price: 300, cost: 100, active: true, sort: 2 });
    T.start(s28, null); T.state.orderDay = null; T.state.cart = {}; T.state.extras = []; T.setView('menu'); await tick();
    var sb28 = $('#stock-save'), tb28 = $('#menu-table');
    ok('stock is entered in the menu table, with a Submit button below it', $$('#menu-table tbody tr').length === 2 && sb28.textContent === 'Submit' && !!(tb28.compareDocumentPosition(sb28) & Node.DOCUMENT_POSITION_FOLLOWING) && !$('#tab-stock') && /stock/i.test(txt('#tab-menu')));
    ok('an item that is not counted shows a dash', $('#stock-r1').placeholder === '-' && !/Not counted/.test(txt('#menu-table')));
    type('#stock-r1', 'abc'); $('#stock-save').click(); await tick();
    ok('stock that is not a whole number is refused and kept on screen', !!$('#stock-err') && $('#stock-r1').value === 'abc');
    type('#stock-r1', '3'); $('#stock-save').click(); await tick(); await tick(); await tick();
    ok('stock saved and shown', T.state.menu.r1.stock === 3 && $('#stock-r1').value === '3' && $('#stock-r2').value === '' && !$('#stock-err'), txt('#menu-table'));
    T.setView('sell'); await tick();
    ok('sell shows how many are left', /3 left/.test(itemBtn('Stock Roll').textContent) && !/left/.test(itemBtn('Free Tea').textContent));
    itemBtn('Stock Roll').click(); itemBtn('Stock Roll').click(); itemBtn('Stock Roll').click(); itemBtn('Stock Roll').click();
    ok('cannot put more in an order than the stock', T.state.cart.r1 === 3, T.state.cart.r1);
    $('[aria-label="One less Stock Roll"]').click(); itemBtn('Free Tea').click(); $('[data-pay="qr"]').click(); $('#save-order').click();
    for (var w28 = 0; w28 < 20 && T.state.menu.r1.stock !== 1; w28++) await tick();
    ok('saving an order takes its quantity off the stock', T.state.menu.r1.stock === 1 && T.state.menu.r2.stock == null, T.state.menu.r1.stock);
    itemBtn('Stock Roll').click(); $('[data-pay="qr"]').click(); $('#save-order').click();
    for (w28 = 0; w28 < 20 && T.state.menu.r1.stock !== 0; w28++) await tick();
    await tick();
    ok('item is marked sold out by itself at 0', T.state.menu.r1.stock === 0 && /Sold out/.test(itemBtn('Stock Roll').textContent), itemBtn('Stock Roll').textContent);
    itemBtn('Stock Roll').click();
    ok('a sold-out item cannot be added', !T.state.cart.r1);
    $('#toast-host button') && 0;
    T.setView('day'); await tick(); await tick();
    var row28 = $$('#orders-table tbody tr').filter(function (r) { return /2 × Stock Roll/.test(r.textContent); })[0];
    row28.querySelector('button').click(); await tick();
    $$('#orders-table [data-reason]')[0].click();
    for (w28 = 0; w28 < 20 && T.state.menu.r1.stock !== 2; w28++) await tick();
    ok('cancelling an order from today gives its stock back', T.state.menu.r1.stock === 2, T.state.menu.r1.stock);
    await tick(); await tick();
    $$('#orders-table tbody tr.voided')[0].querySelector('button').click();
    for (w28 = 0; w28 < 20 && T.state.menu.r1.stock !== 0; w28++) await tick();
    ok('restoring the order takes the stock again', T.state.menu.r1.stock === 0, T.state.menu.r1.stock);
    T.setView('menu'); await tick();
    ok('menu shows the item as sold out', /Sold out/.test(txt('#menu-table')) && $('#stock-r1').value === '0');
    type('#stock-r1', ''); $('#stock-save').click(); await tick(); await tick(); await tick();
    T.setView('sell'); await tick();
    ok('emptying the stock stops counting and puts the item back on sale', T.state.menu.r1.stock == null && !/Sold out|left/.test(itemBtn('Stock Roll').textContent), itemBtn('Stock Roll').textContent);

    // 29. the on-device database keeps every change when several are saved together
    var idb29 = T.IdbStore(); await idb29.ready;
    await Promise.all([idb29.saveMenuItem('z1', { name: 'Z1', price: 100 }), idb29.saveMenuItem('z2', { name: 'Z2', price: 200 }), idb29.saveMenuItem('z3', { name: 'Z3', price: 300 })]);
    var m29 = (await idb29.exportAll()).menu;
    ok('three menu saves started together are all kept', !!m29.z1 && !!m29.z2 && !!m29.z3, Object.keys(m29));

    // 30. backup: button on every screen, and a backup by itself when the cash count is saved
    try { localStorage.removeItem('cn-till-backup-at'); localStorage.removeItem('cn-till-auto-backup'); } catch (e) {}
    T.renderBackupBanner();
    ok('backup button with a disk icon is in the top bar', !!$('#bar-backup svg') && $('#bar-backup').hidden === false && $('#bar-backup').getAttribute('aria-label') === 'Save a backup file now');
    $('#bar-backup').click();
    for (var w30 = 0; w30 < 20 && !localStorage.getItem('cn-till-backup-at'); w30++) await tick();
    ok('top bar button makes a backup', !!localStorage.getItem('cn-till-backup-at'));
    ok('no second automatic backup on the same day', (await T.autoBackup()) === false);
    localStorage.setItem('cn-till-backup-at', String(Date.now() - 2 * 86400000));
    T.state.day = tk; T.state.cf = { day: tk, float: '', counted: '10' }; await T.saveCount();
    for (w30 = 0; w30 < 20 && Date.now() - Number(localStorage.getItem('cn-till-backup-at')) > 60000; w30++) await tick();
    ok('saving the cash count makes a backup by itself', Date.now() - Number(localStorage.getItem('cn-till-backup-at')) < 60000);
    T.setView('export'); await tick(); await tick();
    ok('automatic backup is on by default and can be switched off', $('#auto-backup').checked === true);
    $('#auto-backup').click(); await tick();
    localStorage.setItem('cn-till-backup-at', String(Date.now() - 2 * 86400000));
    ok('switched off: no automatic backup', localStorage.getItem('cn-till-auto-backup') === 'off' && (await T.autoBackup()) === false);
    try { localStorage.removeItem('cn-till-auto-backup'); localStorage.removeItem('cn-till-backup-at'); } catch (e) {}

    // 31. editing an item and hiding it still work beside the stock boxes
    T.setView('menu'); await tick();
    type('#stock-r2', '7');
    $$('#menu-table tbody tr')[0].querySelector('button').click(); await tick();
    ok('typed stock is kept while an item is being edited', !!$('#menu-form') && $('#stock-r2').value === '7');
    $('#stock-save').click(); await tick(); await tick(); await tick();
    ok('Submit saves the stock without touching the open item form', T.state.menu.r2.stock === 7 && T.state.menu.r1.price === 1000, T.state.menu.r2);

    // 32. online backup, against a stand-in for Firebase
    var wipe32 = function () { ['cn-till-v1', 'cn-till-cart', 'cn-till-cloud', 'cn-till-cloud-dirty', 'cn-till-cloud-ok', 'cn-till-backup-at'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); };
    var realFetch = window.fetch, fake = { docs: {}, tokenOk: true, down: false, calls: 0 };
    var reply = function (status, body) { return Promise.resolve(new Response(JSON.stringify(body), { status: status, headers: { 'Content-Type': 'application/json' } })); };
    window.fetch = function (url, opts) {
      url = String(url); opts = opts || {};
      if (url.indexOf('googleapis.com') < 0) return realFetch.apply(window, arguments);
      fake.calls++;
      if (fake.down) return Promise.reject(new TypeError('offline'));
      if (url.indexOf('accounts:signInWithPassword') > 0) { var b = JSON.parse(opts.body); return b.password === 'right' ? reply(200, { localId: 'u1', idToken: 'tok', refreshToken: 'ref', expiresIn: '0' }) : reply(400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }); }
      if (url.indexOf('securetoken') > 0) return fake.tokenOk ? reply(200, { id_token: 'tok', refresh_token: 'ref', expires_in: '3600' }) : reply(400, { error: { message: 'TOKEN_EXPIRED' } });
      if ((opts.headers || {}).Authorization !== 'Bearer tok') return reply(401, {});
      var path = decodeURIComponent(url.split('/documents/')[1].split('?')[0]), key = path.split('/')[3];
      if (path.indexOf('tills/u1/docs') !== 0) return reply(403, {});
      if (!key) return reply(200, { documents: Object.keys(fake.docs).map(function (k) { return { name: 'x/tills/u1/docs/' + k, fields: { json: { stringValue: fake.docs[k] } } }; }) });
      if (opts.method === 'PATCH') { fake.docs[key] = JSON.parse(opts.body).fields.json.stringValue; return reply(200, {}); }
      return fake.docs[key] ? reply(200, { fields: { json: { stringValue: fake.docs[key] } } }) : reply(404, {});
    };
    var online = function (key) { return JSON.parse(fake.docs[key] || '{}'); };
    wipe32();
    T.start(T.LocalStore(), null); T.setView('export'); await tick(); await tick();
    ok('online backup says it is not set up when there is no Firebase project', !!$('#cloud-off') && !$('#cloud-email'));
    window.__TILL_FIREBASE__ = { apiKey: 'k', projectId: 'p' };
    T.start(T.LocalStore(), null);
    await T.store().saveMenuItem('c1', { name: 'Cloud Roll', cat: 'Rolls', price: 1000, cost: 400, active: true, sort: 1 });
    await T.store().putOrder(tk, 'a1', { id: 'a1', ts: Date.now(), items: [{ id: 'c1', name: 'Cloud Roll', qty: 1, price: 1000, cost: 400 }], total: 1000, cost: 400, pay: 'cash', voided: false });
    T.setView('export'); await tick(); await tick();
    ok('sign-in form is shown, and nothing is sent before signing in', !!$('#cloud-email') && !!$('#cloud-pass') && fake.calls === 0, fake.calls);
    ok('wrong password is refused with a clear message', (await T.cloud.signIn('owner@example.com', 'wrong')) === false && /not right/.test(txt('#cloud-err')) && !localStorage.getItem('cn-till-cloud'));
    ok('sign-in works', (await T.cloud.signIn('owner@example.com', 'right')) === true && /owner@example\.com/.test(txt('#cloud-who')), txt('#cloud-panel'));
    ok('everything already on the device is copied online at sign-in', !!online('day_' + tk).a1 && !!online('menu').c1 && T.cloud.state.dirty && Object.keys(T.cloud.state.dirty).length === 0, Object.keys(fake.docs));
    ok('status shows the backup is done, and the file reminder steps aside', /Backed up online/.test(txt('#status-text')) && $('#backup-banner').hidden === true, txt('#status-text'));
    await T.store().putOrder(tk, 'a2', { id: 'a2', ts: Date.now(), items: [{ id: 'c1', name: 'Cloud Roll', qty: 2, price: 1000, cost: 400 }], total: 2000, cost: 800, pay: 'qr', voided: false });
    ok('a new order is queued for the online backup', Object.keys(T.cloud.state.dirty).join() === 'day_' + tk && /Waiting/.test(txt('#status-text')), txt('#status-text'));
    ok('the queued order is copied online', (await T.cloud.flush()) === true && !!online('day_' + tk).a2 && !!online('day_' + tk).a1);
    await T.store().patchOrder(tk, 'a2', { voided: true, voidReason: 'Refund given' }); await T.cloud.flush();
    ok('a cancelled order is cancelled online too', online('day_' + tk).a2.voided === true);
    await T.store().saveExpense('e32', { date: tk, cat: 'Packaging', note: 'Boxes', amount: 900, ts: 1 }); await T.cloud.flush();
    ok('spending is copied online', online('expenses').e32.amount === 900);
    fake.down = true;
    await T.store().putOrder(tk, 'a3', { id: 'a3', ts: Date.now(), items: [{ id: 'c1', name: 'Cloud Roll', qty: 1, price: 1000, cost: 400 }], total: 1000, cost: 400, pay: 'cash', voided: false });
    ok('with no internet the order stays queued', (await T.cloud.flush()) === false && !online('day_' + tk).a3 && Object.keys(T.cloud.state.dirty).length === 1 && /Waiting/.test(txt('#status-text')), txt('#status-text'));
    fake.down = false;
    ok('it is copied once the internet is back', (await T.cloud.flush()) === true && !!online('day_' + tk).a3);
    var d32 = online('day_' + tk); d32.other = { id: 'other', ts: Date.now() - 5, items: [{ id: 'c1', name: 'Cloud Roll', qty: 3, price: 1000, cost: 400 }], total: 3000, cost: 1200, pay: 'qr', voided: false }; fake.docs['day_' + tk] = JSON.stringify(d32);
    await T.store().putOrder(tk, 'a4', { id: 'a4', ts: Date.now(), items: [{ id: 'c1', name: 'Cloud Roll', qty: 1, price: 1000, cost: 400 }], total: 1000, cost: 400, pay: 'cash', voided: false }); await T.cloud.flush();
    var loc32 = (await T.store().exportAll()).days[tk];
    ok('an order from another device is kept online and read in here', !!online('day_' + tk).other && !!online('day_' + tk).a4 && !!loc32.other, Object.keys(loc32));
    fake.tokenOk = false; T.cloud.state.token = null;
    await T.store().putOrder(tk, 'a5', { id: 'a5', ts: Date.now(), items: [], total: 0, cost: 0, pay: 'cash', voided: false });
    ok('a rejected sign-in is reported and the order stays queued', (await T.cloud.flush()) === false && /Sign in again/.test(txt('#status-text')) && Object.keys(T.cloud.state.dirty).length === 1, txt('#status-text'));
    fake.tokenOk = true;
    // a new device: nothing on it, sign in, everything comes back
    wipe32();
    T.start(T.LocalStore(), null); await tick(); await tick();
    ok('a new device starts empty', Object.keys((await T.store().exportAll()).days).length === 0);
    ok('signing in on a new device works', (await T.cloud.signIn('owner@example.com', 'right')) === true);
    var new32 = await T.store().exportAll();
    ok('the new device gets the orders, spending and menu back', !!new32.days[tk] && !!new32.days[tk].a1 && new32.days[tk].a2.voided === true && !!new32.days[tk].other && new32.expenses.e32.amount === 900 && !!new32.menu.c1, Object.keys(new32.days[tk] || {}));
    // reopening the app while signed in keeps the session
    T.start(T.LocalStore(), null); await tick(); await tick(); await tick();
    ok('the sign-in is kept when the app is opened again', !!T.cloud.state.session && T.cloud.state.session.email === 'owner@example.com');
    T.setView('export'); await tick(); await tick();
    $('#cloud-out').click(); await tick();
    ok('sign out stops the online backup and leaves the orders on the device', !localStorage.getItem('cn-till-cloud') && !!$('#cloud-email') && !!(await T.store().exportAll()).days[tk].a1 && /Saved on this device/.test(txt('#status-text')));
    window.fetch = realFetch; delete window.__TILL_FIREBASE__; wipe32();
    T.start(T.LocalStore(), null); await tick();

    // 26. a failed write to device storage is reported
    var realSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error('full'); };
    var full = T.LocalStore(), refused = false;
    try { await full.putOrder(tk, 'z', { id: 'z', ts: 1, items: [], total: 0, cost: 0, pay: 'qr', voided: false }); } catch (e) { refused = true; }
    Storage.prototype.setItem = realSet;
    ok('full device storage makes the save fail instead of pretending', refused);
  } catch (e) { fail++; out.push('CRASH ' + (e && e.stack ? e.stack : e)); }
  var pre = document.createElement('pre'); pre.id = 'selftest';
  pre.textContent = 'RESULT pass=' + pass + ' fail=' + fail + '\n' + out.join('\n') + '\nEND';
  document.body.appendChild(pre);
  try { fetch('/result?name=e2e', { method: 'POST', body: pre.textContent }); } catch (e) {}
})();
