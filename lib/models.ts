export type Asset = {
  id: string;
  request_id: string;
  purpose: string;
  filename: string;
  mime_type: string | null;
  drive_url: string | null;
  private_object_path: string | null;
  ready: boolean;
};
export type Deliverable = { id: string; label: string; sort_order: number };
export type ReviewVersion = {
  id: string;
  version_no: number;
  note: string;
  published_at: string;
};
export type Mapping = {
  review_version_id: string;
  asset_id: string;
  deliverable_id: string;
  page_number: number | null;
};
export type Comment = {
  id: string;
  review_version_id: string | null;
  deliverable_id: string | null;
  author_id: string;
  body: string;
  visibility: string;
  created_at: string;
};
export type Archive = {
  id: string;
  review_version_id: string;
  status: string;
  drive_url: string | null;
  confirmed_at: string | null;
};
