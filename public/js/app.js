
const $ = (id) => document.getElementById(id);
let currentReport = null;
let historyCache = [];

const money = (n) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
const number = (n) => new Intl.NumberFormat('en-US').format(Number(n)||0);
const clean = (v) => String(v ?? '').trim();
const norm = (v) => clean(v).toLowerCase().replace(/\s+/g,' ').replace(/[’']/g,"'");
const num = (v) => { if (typeof v === 'number') return v; const n = Number(String(v ?? '').replace(/[$,]/g,'')); return Number.isFinite(n) ? n : 0; };
const pick = (row, names) => { const keys = Object.keys(row); for (const name of names) { const k = keys.find(x => norm(x) === norm(name)); if (k) return row[k]; } return undefined; };

async function readSheet(file, sheetName, headerRow=0) {
  if (!file) throw new Error('Please select all three Excel files.');
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data,{type:'array',cellDates:true});
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error(`Sheet "${sheetName}" was not found in ${file.name}.`);
  return XLSX.utils.sheet_to_json(sheet,{range:headerRow,defval:'',raw:false});
}

function storeIdFromLocation(location) {
  const match = clean(location).match(/^\s*(\d+)\s*:/);
  return match ? String(Number(match[1])) : '';
}

function buildReport(poRows, callingRows, eolRows) {
  const dealerByStore = new Map();

  for (const row of callingRows) {
    const id = clean(pick(row,['Store ID']));
    const dealer = clean(pick(row,['Dealer']));
    if (id && dealer) dealerByStore.set(String(Number(id)),dealer);
  }

  const eolBySku = new Map();

  for (const row of eolRows) {
    const sku = clean(pick(row,['Vendor SKU','SKU'])).toUpperCase();
    if (sku) eolBySku.set(sku, true);
  }

  const grouped = new Map();
  const unmatched = [];
  let filteredRows = 0;

  for (const row of poRows) {
    const category = clean(pick(row,['Product Category'])).toUpperCase();
    if (category !== 'DEVICE') continue;

    filteredRows++;

    const location = clean(pick(row,['Ordered At']));
    const storeId = storeIdFromLocation(location);
    const dealer = dealerByStore.get(storeId);
    const sku = clean(pick(row,['SKU'])).toUpperCase();
    const device = clean(pick(row,['Product Name']));

    if (!dealer) {
      unmatched.push({location:location || '(blank location)',sku,device});
      continue;
    }

    const key = `${dealer}|||${sku}`;
    const qty = num(pick(row,['# Ordered']));
    const costOrdered = num(pick(row,['Cost Ordered']));
    const unitCost = num(pick(row,['Catalog Cost']));

    if (!grouped.has(key)) {
      grouped.set(key,{
        dealer,
        device,
        sku,
        eol:eolBySku.has(sku)?'EOL':'Not EOL',
        unitCost,
        qty:0,
        value:0
      });
    }

    const item = grouped.get(key);
    item.qty += qty;
    item.value += costOrdered;

    if (!item.device && device) item.device = device;
    if (!item.unitCost && unitCost) item.unitCost = unitCost;
  }

  const rows = [...grouped.values()].sort(
    (a,b)=>a.dealer.localeCompare(b.dealer)||a.device.localeCompare(b.device)
  );

  return {
    rows,
    unmatched,
    filteredRows,
    matchedRows:filteredRows-unmatched.length,
    totalQty:rows.reduce((s,r)=>s+r.qty,0),
    totalValue:rows.reduce((s,r)=>s+r.value,0),
    dealerCount:new Set(rows.map(r=>r.dealer)).size,
    skuCount:new Set(rows.map(r=>r.sku)).size
  };
}

function renderReport(report, generatedAt=new Date().toISOString()) {
  currentReport = report;

  const dealers = [...new Set(report.rows.map(r=>r.dealer))].sort();

  $('dealerFilter').innerHTML =
    '<option value="">All dealers</option>'+
    dealers.map(d=>`<option>${escapeHtml(d)}</option>`).join('');

  $('statQty').textContent = number(report.totalQty);
  $('statValue').textContent = money(report.totalValue);
  $('statDealers').textContent = number(report.dealerCount);
  $('statSkus').textContent = number(report.skuCount);

  $('reportMeta').textContent =
    `${report.rows.length} dealer-SKU rows · Generated ${new Date(generatedAt).toLocaleString()}`;

  drawTable();
  $('downloadBtn').disabled = false;

  const box=$('unmatchedBox');

  if(report.unmatched.length) {
    box.classList.remove('hidden');
    box.innerHTML=
      `<strong>${report.unmatched.length} DEVICE row(s) could not be mapped to a dealer.</strong><br>`+
      report.unmatched.slice(0,8)
        .map(x=>escapeHtml(`${x.location} · ${x.sku} · ${x.device}`))
        .join('<br>')+
      (report.unmatched.length>8?'<br>…':'');
  } else {
    box.classList.add('hidden');
    box.textContent='';
  }
}

function drawTable() {
  if(!currentReport)return;

  const dealer=$('dealerFilter').value;
  const q=norm($('searchInput').value);

  const rows=currentReport.rows.filter(r=>
    (!dealer||r.dealer===dealer)&&
    (!q||norm(r.device).includes(q)||norm(r.sku).includes(q))
  );

  $('reportBody').innerHTML=rows.length
    ? rows.map(r=>`<tr>
        <td><strong>${escapeHtml(r.dealer)}</strong></td>
        <td>${escapeHtml(r.device)}</td>
        <td>${escapeHtml(r.sku)}</td>
        <td><span class="${r.eol==='EOL'?'eol-pill':'not-eol-pill'}">${r.eol}</span></td>
        <td class="num">${money(r.unitCost)}</td>
        <td class="num">${number(r.qty)}</td>
        <td class="num">${money(r.value)}</td>
      </tr>`).join('')
    : '<tr><td colspan="7" class="empty">No matching device records.</td></tr>';

  const totalQty=rows.reduce((s,r)=>s+r.qty,0);
  const totalValue=rows.reduce((s,r)=>s+r.value,0);

  $('reportFoot').innerHTML=
    `<tr><td colspan="5">Displayed total</td>
    <td class="num">${number(totalQty)}</td>
    <td class="num">${money(totalValue)}</td></tr>`;
}

function escapeHtml(s) {
  return String(s??'').replace(/[&<>"']/g,c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]));
}

function showMessage(text,type='') {
  $('uploadMessage').textContent=text;
  $('uploadMessage').className=`message ${type}`;
}

async function generate() {
  const poFile=$('poFile').files[0];
  const callingFile=$('callingFile').files[0];
  const eolFile=$('eolFile').files[0];

  if(!poFile||!callingFile||!eolFile) {
    showMessage('Please select Purchase Order, Calling Tree and EOL files.','error');
    return;
  }

  $('generateBtn').disabled=true;
  showMessage('Reading Excel files and calculating dealer-wise DEVICE totals…');

  try {
    const [poRows,callingRows,eolRows]=await Promise.all([
      readSheet(poFile,'Report Output1',2),
      readSheet(callingFile,'ALL STORES',0),
      readSheet(eolFile,'MAIN SHEET',0)
    ]);

    const report=buildReport(poRows,callingRows,eolRows);

    if(!report.rows.length) {
      throw new Error('No dealer-mapped DEVICE rows were found. Check the workbook headers and store IDs.');
    }

    const snapshot={
      id:crypto.randomUUID(),
      generatedAt:new Date().toISOString(),
      sourceFiles:{
        purchaseOrder:poFile.name,
        callingTree:callingFile.name,
        eol:eolFile.name
      },
      ...report
    };

    showMessage(`Calculated ${report.rows.length} dealer-SKU rows. Saving historical snapshot to cloud…`);

    const response=await fetch('/.netlify/functions/reports',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(snapshot)
    });

    const result=await response.json();

    if(!response.ok) {
      throw new Error(result.error||'Cloud storage failed.');
    }

    renderReport(snapshot,snapshot.generatedAt);

    showMessage(
      `Success! ${number(report.totalQty)} devices and ${money(report.totalValue)} across ${report.dealerCount} dealers. Historical snapshot saved.`,
      'success'
    );

    await loadHistory();

  } catch(err) {
    showMessage(err.message||'Unable to generate report.','error');
  } finally {
    $('generateBtn').disabled=false;
  }
}

async function loadHistory() {
  try {
    const res=await fetch('/.netlify/functions/reports');

    if(!res.ok) throw new Error('Unable to load cloud history');

    historyCache=await res.json();

    $('historyList').innerHTML=historyCache.length
      ? historyCache.map(h=>`<div class="history-item">
          <div>
            <strong>${new Date(h.generatedAt).toLocaleString()}</strong>
            <small>${escapeHtml(h.sourceFiles?.purchaseOrder||'Purchase Order')} · ${number(h.totalQty)} devices · ${money(h.totalValue)} · ${number(h.dealerCount)} dealers</small>
          </div>
          <div class="history-actions">
            <button class="secondary-btn" data-open="${h.id}">Open report</button>
          </div>
        </div>`).join('')
      : '<div class="empty">No historical reports yet. Generate your first report above.</div>';

    $('historyList').querySelectorAll('[data-open]').forEach(b=>
      b.addEventListener('click',()=>openHistory(b.dataset.open))
    );

  } catch(e) {
    $('historyList').innerHTML=
      '<div class="empty">Cloud history is not connected yet. Deploy the Netlify Functions and configure Blobs first.</div>';
  }
}

async function openHistory(id) {
  try {
    const res=await fetch(`/.netlify/functions/reports?id=${encodeURIComponent(id)}`);

    if(!res.ok) throw new Error('Could not open report');

    const report=await res.json();

    renderReport(report,report.generatedAt);
    location.hash='#device-report';

  } catch(e) {
    alert(e.message);
  }
}

function exportExcel() {
  if(!currentReport)return;

  const data=currentReport.rows.map(r=>({
    Dealer:r.dealer,
    'Device Name':r.device,
    'Vendor SKU':r.sku,
    'EOL Status':r.eol,
    'Unit Cost':r.unitCost,
    'Order Qty':r.qty,
    'Order Value':r.value
  }));

  const ws=XLSX.utils.json_to_sheet(data);
  const wb=XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(wb,ws,'Device Wise');
  XLSX.writeFile(wb,'Device_Wise_Report.xlsx');
}

$('generateBtn').addEventListener('click',generate);
$('dealerFilter').addEventListener('change',drawTable);
$('searchInput').addEventListener('input',drawTable);
$('downloadBtn').addEventListener('click',exportExcel);
$('refreshHistory').addEventListener('click',loadHistory);

loadHistory();