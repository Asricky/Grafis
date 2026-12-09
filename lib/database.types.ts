export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      acceptance_members: {
        Row: {
          accepted_at: string;
          member_id: string;
          request_id: string;
          role_at_acceptance: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          member_id: string;
          request_id: string;
          role_at_acceptance: string;
        };
        Update: {
          accepted_at?: string;
          member_id?: string;
          request_id?: string;
          role_at_acceptance?: string;
        };
        Relationships: [
          {
            foreignKeyName: "acceptance_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "acceptance_members_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          key: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      asset_cleanup_jobs: {
        Row: {
          asset_id: string;
          attempts: number;
          created_at: string;
          id: string;
          last_error: string | null;
          object_path: string;
          request_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          attempts?: number;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          object_path: string;
          request_id: string;
          status?: string;
        };
        Update: {
          asset_id?: string;
          attempts?: number;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          object_path?: string;
          request_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "asset_cleanup_jobs_asset_id_fkey";
            columns: ["asset_id"];
            isOneToOne: true;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "asset_cleanup_jobs_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      assets: {
        Row: {
          byte_size: number | null;
          created_at: string;
          drive_url: string | null;
          filename: string;
          id: string;
          mime_type: string | null;
          page_count: number | null;
          private_object_path: string | null;
          purpose: string;
          ready: boolean;
          request_id: string;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          byte_size?: number | null;
          created_at?: string;
          drive_url?: string | null;
          filename: string;
          id?: string;
          mime_type?: string | null;
          page_count?: number | null;
          private_object_path?: string | null;
          purpose: string;
          ready?: boolean;
          request_id: string;
          uploaded_by: string;
        };
        Update: {
          byte_size?: number | null;
          created_at?: string;
          drive_url?: string | null;
          filename?: string;
          id?: string;
          mime_type?: string | null;
          page_count?: number | null;
          private_object_path?: string | null;
          purpose?: string;
          ready?: boolean;
          request_id?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assets_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assets_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          entity_id: string | null;
          id: string;
          reason: string | null;
          safe_payload: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          entity_id?: string | null;
          id?: string;
          reason?: string | null;
          safe_payload?: NonNullable<Json>;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          entity_id?: string | null;
          id?: string;
          reason?: string | null;
          safe_payload?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      brief_references: {
        Row: {
          asset_id: string | null;
          content_unit_id: string | null;
          external_url: string | null;
          id: string;
          label: string;
          request_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          asset_id?: string | null;
          content_unit_id?: string | null;
          external_url?: string | null;
          id: string;
          label: string;
          request_id: string;
          sort_order: number;
        };
        Update: {
          asset_id?: string | null;
          content_unit_id?: string | null;
          external_url?: string | null;
          id?: string;
          label?: string;
          request_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "brief_references_request_id_asset_id_fkey";
            columns: ["request_id", "asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "brief_references_request_id_content_unit_id_fkey";
            columns: ["request_id", "content_unit_id"];
            isOneToOne: false;
            referencedRelation: "content_units";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "brief_references_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      brief_revision_assets: {
        Row: {
          asset_id: string;
          brief_revision_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          brief_revision_id: string;
          request_id: string;
        };
        Update: {
          asset_id?: string;
          brief_revision_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brief_revision_assets_request_id_asset_id_fkey";
            columns: ["request_id", "asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "brief_revision_assets_request_id_brief_revision_id_fkey";
            columns: ["request_id", "brief_revision_id"];
            isOneToOne: false;
            referencedRelation: "request_brief_revisions";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      content_formats: {
        Row: {
          channel: string | null;
          code: string;
          content_kind: string;
          label: string;
          request_type: string;
          strategy: string;
          unit_mode: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string | null;
          code: string;
          content_kind: string;
          label: string;
          request_type: string;
          strategy: string;
          unit_mode: string;
        };
        Update: {
          channel?: string | null;
          code?: string;
          content_kind?: string;
          label?: string;
          request_type?: string;
          strategy?: string;
          unit_mode?: string;
        };
        Relationships: [];
      };
      content_units: {
        Row: {
          copy_doc: NonNullable<Json>;
          id: string;
          no_copywriting: boolean;
          notes_doc: NonNullable<Json>;
          request_id: string;
          sort_order: number;
          title: string;
          unit_kind: string;
        };
        ComputedFields: never;
        Insert: {
          copy_doc: NonNullable<Json>;
          id: string;
          no_copywriting: boolean;
          notes_doc: NonNullable<Json>;
          request_id: string;
          sort_order: number;
          title: string;
          unit_kind: string;
        };
        Update: {
          copy_doc?: NonNullable<Json>;
          id?: string;
          no_copywriting?: boolean;
          notes_doc?: NonNullable<Json>;
          request_id?: string;
          sort_order?: number;
          title?: string;
          unit_kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_units_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      department_liaisons: {
        Row: {
          assigned_by: string;
          department_id: string;
          effective_from: string;
          effective_to: string | null;
          id: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_by: string;
          department_id: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          member_id: string;
        };
        Update: {
          assigned_by?: string;
          department_id?: string;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "department_liaisons_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "department_liaisons_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "department_liaisons_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      departments: {
        Row: {
          code: string;
          id: string;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          code?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      integration_jobs: {
        Row: {
          attempts: number;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          drive_url: string | null;
          id: string;
          idempotency_key: string;
          last_error_safe: string | null;
          request_id: string;
          review_version_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          drive_url?: string | null;
          id?: string;
          idempotency_key: string;
          last_error_safe?: string | null;
          request_id: string;
          review_version_id: string;
          status?: string;
        };
        Update: {
          attempts?: number;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          drive_url?: string | null;
          id?: string;
          idempotency_key?: string;
          last_error_safe?: string | null;
          request_id?: string;
          review_version_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "integration_jobs_confirmed_by_fkey";
            columns: ["confirmed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "integration_jobs_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "integration_jobs_review_version_id_fkey";
            columns: ["review_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          message: string;
          read_at: string | null;
          recipient_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          message: string;
          read_at?: string | null;
          recipient_id: string;
          request_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          message?: string;
          read_at?: string | null;
          recipient_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "request_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      operational_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string;
          ended_at: string | null;
          id: string;
          member_id: string;
          request_id: string;
          responsibility: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by: string;
          ended_at?: string | null;
          id?: string;
          member_id: string;
          request_id: string;
          responsibility: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string;
          ended_at?: string | null;
          id?: string;
          member_id?: string;
          request_id?: string;
          responsibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "operational_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "operational_assignments_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "operational_assignments_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_evaluations: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          id: string;
          issues: NonNullable<Json>;
          policy_version_id: string | null;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          id?: string;
          issues: NonNullable<Json>;
          policy_version_id?: string | null;
          request_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          id?: string;
          issues?: NonNullable<Json>;
          policy_version_id?: string | null;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "policy_evaluations_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_evaluations_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "request_policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_evaluations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_exception_grants: {
        Row: {
          created_at: string;
          expires_at: string;
          granted_by: string;
          id: string;
          operation: string;
          reason: string;
          request_id: string;
          request_row_version: number;
          rule_code: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          granted_by: string;
          id?: string;
          operation: string;
          reason: string;
          request_id: string;
          request_row_version: number;
          rule_code: string;
          used_at?: string | null;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          granted_by?: string;
          id?: string;
          operation?: string;
          reason?: string;
          request_id?: string;
          request_row_version?: number;
          rule_code?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "policy_exception_grants_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_exception_grants_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_exceptions: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          id: string;
          reason: string;
          request_id: string;
          rule_code: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          id?: string;
          reason: string;
          request_id: string;
          rule_code: string;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          id?: string;
          reason?: string;
          request_id?: string;
          rule_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "policy_exceptions_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_exceptions_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          department_id: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["account_role"];
        };
        ComputedFields: never;
        Insert: {
          department_id: string;
          email: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role: Database["public"]["Enums"]["account_role"];
        };
        Update: {
          department_id?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["account_role"];
        };
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      publication_events: {
        Row: {
          actor_id: string;
          after_json: NonNullable<Json>;
          before_json: Json | null;
          created_at: string;
          id: string;
          reason: string | null;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          after_json: NonNullable<Json>;
          before_json?: Json | null;
          created_at?: string;
          id?: string;
          reason?: string | null;
          request_id: string;
        };
        Update: {
          actor_id?: string;
          after_json?: NonNullable<Json>;
          before_json?: Json | null;
          created_at?: string;
          id?: string;
          reason?: string | null;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "publication_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "publication_events_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_assignments: {
        Row: {
          assigned_at: string;
          assignment_role: string;
          ended_at: string | null;
          id: string;
          member_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assignment_role: string;
          ended_at?: string | null;
          id?: string;
          member_id: string;
          request_id: string;
        };
        Update: {
          assigned_at?: string;
          assignment_role?: string;
          ended_at?: string | null;
          id?: string;
          member_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_assignments_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_assignments_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_brief_revisions: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          request_id: string;
          revision_no: number;
          snapshot_json: NonNullable<Json>;
          template_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          request_id: string;
          revision_no: number;
          snapshot_json: NonNullable<Json>;
          template_version_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          request_id?: string;
          revision_no?: number;
          snapshot_json?: NonNullable<Json>;
          template_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_brief_revisions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_brief_revisions_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_brief_revisions_template_version_id_fkey";
            columns: ["template_version_id"];
            isOneToOne: false;
            referencedRelation: "template_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      request_deliverables: {
        Row: {
          content_unit_id: string | null;
          id: string;
          label: string;
          request_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          content_unit_id?: string | null;
          id?: string;
          label: string;
          request_id: string;
          sort_order: number;
        };
        Update: {
          content_unit_id?: string | null;
          id?: string;
          label?: string;
          request_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "request_deliverables_request_id_content_unit_id_fkey";
            columns: ["request_id", "content_unit_id"];
            isOneToOne: false;
            referencedRelation: "content_units";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "request_deliverables_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_events: {
        Row: {
          actor_id: string;
          event_type: string;
          from_status: Database["public"]["Enums"]["request_status"] | null;
          id: string;
          occurred_at: string;
          request_id: string;
          summary: string;
          to_status: Database["public"]["Enums"]["request_status"] | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          event_type: string;
          from_status?: Database["public"]["Enums"]["request_status"] | null;
          id?: string;
          occurred_at?: string;
          request_id: string;
          summary: string;
          to_status?: Database["public"]["Enums"]["request_status"] | null;
        };
        Update: {
          actor_id?: string;
          event_type?: string;
          from_status?: Database["public"]["Enums"]["request_status"] | null;
          id?: string;
          occurred_at?: string;
          request_id?: string;
          summary?: string;
          to_status?: Database["public"]["Enums"]["request_status"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "request_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_events_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_policy_versions: {
        Row: {
          config: NonNullable<Json>;
          confirmation: string | null;
          created_by: string | null;
          id: string;
          published_at: string | null;
          version_no: number;
        };
        ComputedFields: never;
        Insert: {
          config: NonNullable<Json>;
          confirmation?: string | null;
          created_by?: string | null;
          id?: string;
          published_at?: string | null;
          version_no: number;
        };
        Update: {
          config?: NonNullable<Json>;
          confirmation?: string | null;
          created_by?: string | null;
          id?: string;
          published_at?: string | null;
          version_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "request_policy_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      request_publication: {
        Row: {
          accepted_version_id: string | null;
          actual_published_at: string | null;
          planned_at: string | null;
          posting_url: string | null;
          recorded_by: string | null;
          request_id: string;
          state: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_version_id?: string | null;
          actual_published_at?: string | null;
          planned_at?: string | null;
          posting_url?: string | null;
          recorded_by?: string | null;
          request_id: string;
          state: string;
        };
        Update: {
          accepted_version_id?: string | null;
          actual_published_at?: string | null;
          planned_at?: string | null;
          posting_url?: string | null;
          recorded_by?: string | null;
          request_id?: string;
          state?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_publication_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_publication_request_id_accepted_version_id_fkey";
            columns: ["request_id", "accepted_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "request_publication_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      requests: {
        Row: {
          accepted_at: string | null;
          accepted_due_at: string | null;
          accepted_pic_id: string | null;
          accepted_version_id: string | null;
          agreed_due_at: string | null;
          brief: NonNullable<Json>;
          brief_json: NonNullable<Json>;
          cancel_reason: string | null;
          created_at: string;
          deleted_at: string | null;
          department_id_snapshot: string | null;
          department_name_snapshot: string | null;
          first_review_at: string | null;
          first_review_pic_id: string | null;
          first_started_at: string | null;
          format_code: string | null;
          id: string;
          original_agreed_due_at: string | null;
          policy_version_id: string | null;
          policy_warnings: NonNullable<Json>;
          previous_request_id: string | null;
          program_name_snapshot: string | null;
          request_code: string | null;
          requested_due_at: string | null;
          requester_email_snapshot: string | null;
          requester_id: string;
          requester_name_snapshot: string | null;
          row_version: number;
          status: Database["public"]["Enums"]["request_status"];
          submitted_at: string | null;
          submitted_brief: Json | null;
          template_version_id: string;
          title: string;
          updated_at: string;
          upload_at: string | null;
          work_program_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_due_at?: string | null;
          accepted_pic_id?: string | null;
          accepted_version_id?: string | null;
          agreed_due_at?: string | null;
          brief?: NonNullable<Json>;
          brief_json?: NonNullable<Json>;
          cancel_reason?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          department_id_snapshot?: string | null;
          department_name_snapshot?: string | null;
          first_review_at?: string | null;
          first_review_pic_id?: string | null;
          first_started_at?: string | null;
          format_code?: string | null;
          id?: string;
          original_agreed_due_at?: string | null;
          policy_version_id?: string | null;
          policy_warnings?: NonNullable<Json>;
          previous_request_id?: string | null;
          program_name_snapshot?: string | null;
          request_code?: string | null;
          requested_due_at?: string | null;
          requester_email_snapshot?: string | null;
          requester_id: string;
          requester_name_snapshot?: string | null;
          row_version?: number;
          status?: Database["public"]["Enums"]["request_status"];
          submitted_at?: string | null;
          submitted_brief?: Json | null;
          template_version_id: string;
          title?: string;
          updated_at?: string;
          upload_at?: string | null;
          work_program_id?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          accepted_due_at?: string | null;
          accepted_pic_id?: string | null;
          accepted_version_id?: string | null;
          agreed_due_at?: string | null;
          brief?: NonNullable<Json>;
          brief_json?: NonNullable<Json>;
          cancel_reason?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          department_id_snapshot?: string | null;
          department_name_snapshot?: string | null;
          first_review_at?: string | null;
          first_review_pic_id?: string | null;
          first_started_at?: string | null;
          format_code?: string | null;
          id?: string;
          original_agreed_due_at?: string | null;
          policy_version_id?: string | null;
          policy_warnings?: NonNullable<Json>;
          previous_request_id?: string | null;
          program_name_snapshot?: string | null;
          request_code?: string | null;
          requested_due_at?: string | null;
          requester_email_snapshot?: string | null;
          requester_id?: string;
          requester_name_snapshot?: string | null;
          row_version?: number;
          status?: Database["public"]["Enums"]["request_status"];
          submitted_at?: string | null;
          submitted_brief?: Json | null;
          template_version_id?: string;
          title?: string;
          updated_at?: string;
          upload_at?: string | null;
          work_program_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "requests_accepted_pic_id_fkey";
            columns: ["accepted_pic_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_department_id_snapshot_fkey";
            columns: ["department_id_snapshot"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_first_review_pic_id_fkey";
            columns: ["first_review_pic_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_format_code_fkey";
            columns: ["format_code"];
            isOneToOne: false;
            referencedRelation: "content_formats";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "requests_id_accepted_version_id_fkey";
            columns: ["id", "accepted_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "requests_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "request_policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_previous_request_id_fkey";
            columns: ["previous_request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_template_version_id_fkey";
            columns: ["template_version_id"];
            isOneToOne: false;
            referencedRelation: "template_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_work_program_id_fkey";
            columns: ["work_program_id"];
            isOneToOne: false;
            referencedRelation: "work_programs";
            referencedColumns: ["id"];
          },
        ];
      };
      review_comments: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          deliverable_id: string | null;
          id: string;
          request_id: string;
          review_version_id: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          deliverable_id?: string | null;
          id?: string;
          request_id: string;
          review_version_id?: string | null;
          visibility: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          deliverable_id?: string | null;
          id?: string;
          request_id?: string;
          review_version_id?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_comments_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comments_request_id_deliverable_id_fkey";
            columns: ["request_id", "deliverable_id"];
            isOneToOne: false;
            referencedRelation: "request_deliverables";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "review_comments_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comments_request_id_review_version_id_fkey";
            columns: ["request_id", "review_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      review_decisions: {
        Row: {
          actor_id: string;
          checklist_confirmed: boolean;
          decided_at: string;
          decision: string;
          id: string;
          reason: string | null;
          request_id: string;
          review_version_id: string;
          revision_kind: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          checklist_confirmed: boolean;
          decided_at?: string;
          decision: string;
          id?: string;
          reason?: string | null;
          request_id: string;
          review_version_id: string;
          revision_kind?: string | null;
        };
        Update: {
          actor_id?: string;
          checklist_confirmed?: boolean;
          decided_at?: string;
          decision?: string;
          id?: string;
          reason?: string | null;
          request_id?: string;
          review_version_id?: string;
          revision_kind?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "review_decisions_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_decisions_request_id_review_version_id_fkey";
            columns: ["request_id", "review_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      review_versions: {
        Row: {
          created_by: string;
          id: string;
          note: string;
          published_at: string;
          request_id: string;
          version_no: number;
        };
        ComputedFields: never;
        Insert: {
          created_by: string;
          id?: string;
          note?: string;
          published_at?: string;
          request_id: string;
          version_no: number;
        };
        Update: {
          created_by?: string;
          id?: string;
          note?: string;
          published_at?: string;
          request_id?: string;
          version_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "review_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_versions_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      template_versions: {
        Row: {
          config: NonNullable<Json>;
          created_by: string | null;
          format_enabled: boolean;
          id: string;
          published_at: string | null;
          template_id: string;
          version_no: number;
        };
        ComputedFields: never;
        Insert: {
          config: NonNullable<Json>;
          created_by?: string | null;
          format_enabled?: boolean;
          id?: string;
          published_at?: string | null;
          template_id: string;
          version_no: number;
        };
        Update: {
          config?: NonNullable<Json>;
          created_by?: string | null;
          format_enabled?: boolean;
          id?: string;
          published_at?: string | null;
          template_id?: string;
          version_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "template_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "template_versions_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "templates";
            referencedColumns: ["id"];
          },
        ];
      };
      templates: {
        Row: {
          id: string;
          is_active: boolean;
          name: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_active?: boolean;
          name: string;
          slug: string;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          name?: string;
          slug?: string;
        };
        Relationships: [];
      };
      version_assets: {
        Row: {
          asset_id: string;
          deliverable_id: string;
          id: string;
          page_number: number | null;
          request_id: string;
          review_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          deliverable_id: string;
          id?: string;
          page_number?: number | null;
          request_id: string;
          review_version_id: string;
        };
        Update: {
          asset_id?: string;
          deliverable_id?: string;
          id?: string;
          page_number?: number | null;
          request_id?: string;
          review_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "version_assets_request_id_asset_id_fkey";
            columns: ["request_id", "asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "version_assets_request_id_deliverable_id_fkey";
            columns: ["request_id", "deliverable_id"];
            isOneToOne: false;
            referencedRelation: "request_deliverables";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "version_assets_request_id_review_version_id_fkey";
            columns: ["request_id", "review_version_id"];
            isOneToOne: false;
            referencedRelation: "review_versions";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      work_programs: {
        Row: {
          department_id: string;
          event_date: string | null;
          id: string;
          is_active: boolean;
          kind: string;
          name: string;
          period: string | null;
          recurrence: string | null;
        };
        ComputedFields: never;
        Insert: {
          department_id: string;
          event_date?: string | null;
          id?: string;
          is_active?: boolean;
          kind: string;
          name: string;
          period?: string | null;
          recurrence?: string | null;
        };
        Update: {
          department_id?: string;
          event_date?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: string;
          name?: string;
          period?: string | null;
          recurrence?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "work_programs_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      active_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["account_role"];
      };
      admin_command: {
        Args: { action: string; payload: Json };
        Returns: undefined;
      };
      admin_command_base: {
        Args: { action: string; payload: Json };
        Returns: undefined;
      };
      admin_command_before_controls: {
        Args: { action: string; payload: Json };
        Returns: undefined;
      };
      assert_https: { Args: { v: string }; Returns: undefined };
      assert_rich: { Args: { depth?: number; doc: Json }; Returns: undefined };
      calendar_events: {
        Args: { end_at: string; filters?: Json; start_at: string };
        Returns: Json[];
      };
      calendar_events_unfiltered: {
        Args: { end_at: string; start_at: string };
        Returns: Json[];
      };
      can_read_asset: { Args: { aid: string }; Returns: boolean };
      can_read_request: { Args: { rid: string }; Returns: boolean };
      emit_event: {
        Args: {
          from_state: Database["public"]["Enums"]["request_status"];
          kind: string;
          rid: string;
          summary: string;
          to_state: Database["public"]["Enums"]["request_status"];
        };
        Returns: undefined;
      };
      eskalasi_admin: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      eskalasi_admin_before_exceptions: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      eskalasi_admin_core: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      filtered_requests: {
        Args: { filters?: Json; scope: string };
        Returns: Json[];
      };
      finalize_asset: { Args: { asset_id: string }; Returns: undefined };
      finalize_asset_checked: {
        Args: { actor_id: string; asset_id: string; pdf_pages?: number };
        Returns: undefined;
      };
      get_kpi: {
        Args: { member_id: string; period_end: string; period_start: string };
        Returns: Json;
      };
      grafis_command: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      grafis_command_v02: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      grafis_command_v03: {
        Args: { action: string; payload: Json };
        Returns: Json;
      };
      guard_policy_issues: {
        Args: {
          exceptions: Json;
          issues: Json;
          operation: string;
          rid: string;
        };
        Returns: undefined;
      };
      is_owner_request: { Args: { rid: string }; Returns: boolean };
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_team: { Args: { pic_only?: boolean; rid: string }; Returns: boolean };
      list_requests: { Args: Record<PropertyKey, never>; Returns: Json[] };
      operational_workload: {
        Args: Record<PropertyKey, never>;
        Returns: Json[];
      };
      policy_issues: {
        Args: {
          b: Json;
          phase: string;
          revision_category?: string;
          rid: string;
        };
        Returns: Json;
      };
      read_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      register_asset: { Args: { payload: Json }; Returns: Json };
      request_by_id: { Args: { rid: string }; Returns: Json };
      request_page: {
        Args: {
          filters?: Json;
          page_no?: number;
          scope: string;
          search_text?: string;
          sort_by?: string;
          status_filter?: string;
        };
        Returns: Json;
      };
      request_summary: {
        Args: { dimension?: string; filters: Json; scope: string };
        Returns: Json[];
      };
      rich_text: { Args: { doc: Json }; Returns: string };
      team_directory: {
        Args: Record<PropertyKey, never>;
        Returns: {
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["account_role"];
        }[];
      };
      validate_brief: {
        Args: { b: Json; conf: Json; old: Json; submitting: boolean };
        Returns: undefined;
      };
      validate_brief_base: {
        Args: { b: Json; conf: Json; old: Json; submitting: boolean };
        Returns: undefined;
      };
      validate_brief_before_controls: {
        Args: { b: Json; conf: Json; old: Json; submitting: boolean };
        Returns: undefined;
      };
      validate_brief_v02: {
        Args: { b: Json; conf: Json; old: Json; submitting: boolean };
        Returns: undefined;
      };
      validate_extensions_definition: {
        Args: { fields: Json };
        Returns: undefined;
      };
      working_days: {
        Args: { conf: Json; end_day: string; start_day: string };
        Returns: number;
      };
    };
    Enums: {
      account_role: "requester" | "dcm_admin" | "super_admin";
      request_status:
        | "DRAFT"
        | "SUBMITTED"
        | "NEEDS_INFO"
        | "QUEUED"
        | "IN_PROGRESS"
        | "IN_REVIEW"
        | "REVISION_REQUESTED"
        | "COMPLETED"
        | "CANCELLED";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_role: ["requester", "dcm_admin", "super_admin"],
      request_status: [
        "DRAFT",
        "SUBMITTED",
        "NEEDS_INFO",
        "QUEUED",
        "IN_PROGRESS",
        "IN_REVIEW",
        "REVISION_REQUESTED",
        "COMPLETED",
        "CANCELLED",
      ],
    },
  },
} as const;
