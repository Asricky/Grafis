import {notFound} from 'next/navigation';
import {requireProfile} from '@/lib/supabase';
import WorkbookDryRun from '@/components/workbook-dry-run';
export default async function Import(){if((await requireProfile()).role!=='super_admin')notFound();return <><div className="page-heading"><div><h1>Workbook Dry-run</h1><p className="muted">Pemeriksaan sumber privat, tanpa menulis data operasional.</p></div></div><WorkbookDryRun/></>;}
