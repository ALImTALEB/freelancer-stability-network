import {readFile} from 'node:fs/promises';
const report=JSON.parse(await readFile(process.argv[2]||'zap-reports/zap-report.json','utf8'));
if(!Array.isArray(report.site)||!report.site.length)throw new Error('ZAP did not scan a site');
// Keep informational/low findings in the artifact. Gate every Medium/High finding
// and missing cookie/browser protections even when ZAP classifies them as Low.
const protections=new Set(['10010','10011','10020','10021','10035','10038','10054','10055']);
const alerts=report.site.flatMap(site=>site.alerts||[]);
const failures=alerts.filter(a=>Number(a.riskcode)>=2||(Number(a.riskcode)>0&&protections.has(String(a.pluginid))));
for(const a of failures)console.error(`ZAP gate: ${a.alert||a.name} (risk ${a.riskcode}, rule ${a.pluginid})`);
console.log(`ZAP: ${alerts.length} alert types reviewed; ${failures.length} blocking findings. Full report retained.`);
if(failures.length)process.exit(1);
