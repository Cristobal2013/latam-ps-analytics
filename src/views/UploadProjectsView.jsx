import { FolderKanban } from 'lucide-react';
import { api } from '../lib/api';
import { parseProjectsWorkbook } from '../lib/parsers/projectsWorkbook';
import { projectUploadChecks } from '../lib/uploadChecks';
import UploadPanel from '../components/UploadPanel';

const UploadProjectsView = ({ existing, setActiveTab, onUploaded }) => {
  const read = async (file) => {
    const { docs, warnings } = parseProjectsWorkbook(new Uint8Array(await file.arrayBuffer()));
    const checks = projectUploadChecks([...docs.values()], existing);
    return {
      count: docs.size,
      summary: checks.summary,
      warnings: [...warnings, ...checks.warnings],
      payload: [...docs].map(([id, data]) => ({ id, data })),
    };
  };

  const upload = async (docs) => {
    await api.replaceDocs('ps_projects_v1', docs);
    return `Done! ${docs.length} projects uploaded.`;
  };

  return (
    <UploadPanel
      icon={FolderKanban} accent="#A78BFA" accentDim="rgba(167,139,250,0.12)"
      title="Upload Project Report" subtitle="Salesforce PS Backlog export (.xlsx)"
      fileLabel="Select Project Report (.xlsx)" buttonLabel="Upload projects"
      read={read} upload={upload}
      onDone={async () => { await onUploaded?.(); setTimeout(() => setActiveTab('changes'), 1500); }}
    />
  );
};

export default UploadProjectsView;
