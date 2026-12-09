import {readFile,writeFile} from 'node:fs/promises';
import {inspectWorkbook} from '../lib/workbook';
const source=process.argv[2],destination=process.argv[3];if(!source||!destination?.replaceAll('\\','/').startsWith('.local/'))throw Error('Usage: npx tsx scripts/workbook-dry-run.ts <private.xlsx> .local/report.json');const result=inspectWorkbook(await readFile(source));await writeFile(destination,JSON.stringify(result,null,2));console.log(JSON.stringify({content:result.content,nonContent:result.nonContent,examplesExcluded:result.examplesExcluded,candidates:result.candidateCount}));
