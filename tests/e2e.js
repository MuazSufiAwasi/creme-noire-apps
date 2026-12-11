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
    qrRow.querySelector('button').click(); await tick(); await tick();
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
    delete window.__TILL_DEFAULT_MENU__;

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
  } catch (e) { fail++; out.push('CRASH ' + (e && e.stack ? e.stack : e)); }
  var pre = document.createElement('pre'); pre.id = 'selftest';
  pre.textContent = 'RESULT pass=' + pass + ' fail=' + fail + '\n' + out.join('\n') + '\nEND';
  document.body.appendChild(pre);
  try { fetch('/result?name=e2e', { method: 'POST', body: pre.textContent }); } catch (e) {}
})();
