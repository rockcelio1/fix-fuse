export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_category_suggestion_logs: {
        Row: {
          chosen_category_id: string | null
          chosen_subcategory_id: string | null
          confidence: number | null
          created_at: string
          elapsed_ms: number | null
          event: string
          id: string
          metadata: Json | null
          suggested_category_id: string | null
          suggested_category_name: string | null
          suggested_subcategory_id: string | null
          suggested_subcategory_name: string | null
          title_preview: string | null
          user_id: string | null
        }
        Insert: {
          chosen_category_id?: string | null
          chosen_subcategory_id?: string | null
          confidence?: number | null
          created_at?: string
          elapsed_ms?: number | null
          event: string
          id?: string
          metadata?: Json | null
          suggested_category_id?: string | null
          suggested_category_name?: string | null
          suggested_subcategory_id?: string | null
          suggested_subcategory_name?: string | null
          title_preview?: string | null
          user_id?: string | null
        }
        Update: {
          chosen_category_id?: string | null
          chosen_subcategory_id?: string | null
          confidence?: number | null
          created_at?: string
          elapsed_ms?: number | null
          event?: string
          id?: string
          metadata?: Json | null
          suggested_category_id?: string | null
          suggested_category_name?: string | null
          suggested_subcategory_id?: string | null
          suggested_subcategory_name?: string | null
          title_preview?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_chat_logs: {
        Row: {
          ai_response: string
          created_at: string
          id: string
          metadata: Json | null
          system_prompt: string | null
          user_id: string | null
          user_message: string
        }
        Insert: {
          ai_response: string
          created_at?: string
          id?: string
          metadata?: Json | null
          system_prompt?: string | null
          user_id?: string | null
          user_message: string
        }
        Update: {
          ai_response?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          system_prompt?: string | null
          user_id?: string | null
          user_message?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string | null
          id: string
          messages: Json
          metadata: Json | null
          status: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          messages?: Json
          metadata?: Json | null
          status?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          messages?: Json
          metadata?: Json | null
          status?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_prompt_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          system_prompt: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          system_prompt: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          system_prompt?: string
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          active_provider: string
          beep_enabled: boolean | null
          beep_sound: string | null
          created_at: string
          gemini_api_key: string | null
          gemini_model: string | null
          id: string
          openai_api_key: string | null
          openai_model: string | null
          system_prompt: string | null
          updated_at: string
        }
        Insert: {
          active_provider?: string
          beep_enabled?: boolean | null
          beep_sound?: string | null
          created_at?: string
          gemini_api_key?: string | null
          gemini_model?: string | null
          id?: string
          openai_api_key?: string | null
          openai_model?: string | null
          system_prompt?: string | null
          updated_at?: string
        }
        Update: {
          active_provider?: string
          beep_enabled?: boolean | null
          beep_sound?: string | null
          created_at?: string
          gemini_api_key?: string | null
          gemini_model?: string | null
          id?: string
          openai_api_key?: string | null
          openai_model?: string | null
          system_prompt?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      article_feedback: {
        Row: {
          article_id: string
          comment: string | null
          created_at: string
          helpful: boolean
          id: string
          user_id: string
        }
        Insert: {
          article_id: string
          comment?: string | null
          created_at?: string
          helpful: boolean
          id?: string
          user_id: string
        }
        Update: {
          article_id?: string
          comment?: string | null
          created_at?: string
          helpful?: boolean
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_feedback_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "article_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_types: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      assets: {
        Row: {
          acquisition_date: string | null
          created_at: string
          department_id: string | null
          id: string
          location: string | null
          manufacturer: string | null
          model: string | null
          name: string
          notes: string | null
          patrimony_code: string | null
          responsible_id: string | null
          serial_number: string | null
          status: Database["public"]["Enums"]["asset_status"]
          type_id: string | null
          updated_at: string
          warranty_until: string | null
        }
        Insert: {
          acquisition_date?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          name: string
          notes?: string | null
          patrimony_code?: string | null
          responsible_id?: string | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          type_id?: string | null
          updated_at?: string
          warranty_until?: string | null
        }
        Update: {
          acquisition_date?: string | null
          created_at?: string
          department_id?: string | null
          id?: string
          location?: string | null
          manufacturer?: string | null
          model?: string | null
          name?: string
          notes?: string | null
          patrimony_code?: string | null
          responsible_id?: string | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          type_id?: string | null
          updated_at?: string
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "asset_types"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          credential_entry_id: string | null
          details: Json | null
          entity: string | null
          entity_id: string | null
          id: string
          ip_address: string | null
          success: boolean | null
          user_agent: string | null
          user_email: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          credential_entry_id?: string | null
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean | null
          user_agent?: string | null
          user_email?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          credential_entry_id?: string | null
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean | null
          user_agent?: string | null
          user_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_confirmation_codes: {
        Row: {
          action_type: string
          attempts: number | null
          code_hash: string
          created_at: string
          email: string
          expires_at: string
          id: string
          user_id: string
        }
        Insert: {
          action_type: string
          attempts?: number | null
          code_hash: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          user_id: string
        }
        Update: {
          action_type?: string
          attempts?: number | null
          code_hash?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      auth_logs: {
        Row: {
          created_at: string | null
          email: string | null
          error_message: string | null
          event: string | null
          id: string
          metadata: Json | null
          provider: string
          redirect_url: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          error_message?: string | null
          event?: string | null
          id?: string
          metadata?: Json | null
          provider: string
          redirect_url?: string | null
          status: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          error_message?: string | null
          event?: string | null
          id?: string
          metadata?: Json | null
          provider?: string
          redirect_url?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      auth_provider_settings: {
        Row: {
          active: boolean
          configured_at: string | null
          configured_by: string | null
          domain: string
          id: string
          last_error_message: string | null
          last_test_at: string | null
          last_test_status: string | null
          provider: string
          provider_type: string
          status: string
          updated_at: string | null
        }
        Insert: {
          active?: boolean
          configured_at?: string | null
          configured_by?: string | null
          domain: string
          id?: string
          last_error_message?: string | null
          last_test_at?: string | null
          last_test_status?: string | null
          provider: string
          provider_type?: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean
          configured_at?: string | null
          configured_by?: string | null
          domain?: string
          id?: string
          last_error_message?: string | null
          last_test_at?: string | null
          last_test_status?: string | null
          provider?: string
          provider_type?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      backup_jobs: {
        Row: {
          backup_type: string
          created_at: string | null
          created_by: string | null
          error_message: string | null
          file_path: string | null
          file_size: number | null
          finished_at: string | null
          id: string
          id_externo: string | null
          metadata: Json | null
          provider: string | null
          started_at: string | null
          status: string
        }
        Insert: {
          backup_type: string
          created_at?: string | null
          created_by?: string | null
          error_message?: string | null
          file_path?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          id_externo?: string | null
          metadata?: Json | null
          provider?: string | null
          started_at?: string | null
          status?: string
        }
        Update: {
          backup_type?: string
          created_at?: string | null
          created_by?: string | null
          error_message?: string | null
          file_path?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          id_externo?: string | null
          metadata?: Json | null
          provider?: string | null
          started_at?: string | null
          status?: string
        }
        Relationships: []
      }
      credential_entries: {
        Row: {
          access_address: string | null
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          device_username: string | null
          encrypted_password: string | null
          id: string
          name: string
          notes: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          access_address?: string | null
          category: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          device_username?: string | null
          encrypted_password?: string | null
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          access_address?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          device_username?: string | null
          encrypted_password?: string | null
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credential_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credential_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credential_versions: {
        Row: {
          change_reason: string | null
          changed_by: string | null
          created_at: string
          credential_entry_id: string | null
          encrypted_password: string
          id: string
        }
        Insert: {
          change_reason?: string | null
          changed_by?: string | null
          created_at?: string
          credential_entry_id?: string | null
          encrypted_password: string
          id?: string
        }
        Update: {
          change_reason?: string | null
          changed_by?: string | null
          created_at?: string
          credential_entry_id?: string | null
          encrypted_password?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_versions_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credential_versions_credential_entry_id_fkey"
            columns: ["credential_entry_id"]
            isOneToOne: false
            referencedRelation: "credential_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      data_processing_records: {
        Row: {
          controller: string
          created_at: string
          created_by: string | null
          data_categories: string[]
          data_subjects: string[]
          dpo_contact: string | null
          id: string
          international_transfer: boolean
          is_active: boolean
          legal_basis: string
          notes: string | null
          purpose: string
          retention_period: string
          security_measures: string | null
          shared_with: string | null
          updated_at: string
        }
        Insert: {
          controller?: string
          created_at?: string
          created_by?: string | null
          data_categories?: string[]
          data_subjects?: string[]
          dpo_contact?: string | null
          id?: string
          international_transfer?: boolean
          is_active?: boolean
          legal_basis: string
          notes?: string | null
          purpose: string
          retention_period: string
          security_measures?: string | null
          shared_with?: string | null
          updated_at?: string
        }
        Update: {
          controller?: string
          created_at?: string
          created_by?: string | null
          data_categories?: string[]
          data_subjects?: string[]
          dpo_contact?: string | null
          id?: string
          international_transfer?: boolean
          is_active?: boolean
          legal_basis?: string
          notes?: string | null
          purpose?: string
          retention_period?: string
          security_measures?: string | null
          shared_with?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      data_retention_policies: {
        Row: {
          auto_purge_enabled: boolean
          created_at: string
          created_by: string | null
          data_type: string
          id: string
          is_active: boolean
          last_purge_at: string | null
          legal_basis: string
          notes: string | null
          retention_days: number
          table_name: string
          updated_at: string
        }
        Insert: {
          auto_purge_enabled?: boolean
          created_at?: string
          created_by?: string | null
          data_type: string
          id?: string
          is_active?: boolean
          last_purge_at?: string | null
          legal_basis: string
          notes?: string | null
          retention_days: number
          table_name: string
          updated_at?: string
        }
        Update: {
          auto_purge_enabled?: boolean
          created_at?: string
          created_by?: string | null
          data_type?: string
          id?: string
          is_active?: boolean
          last_purge_at?: string | null
          legal_basis?: string
          notes?: string | null
          retention_days?: number
          table_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      database_index_recommendations: {
        Row: {
          columns: string[]
          created_at: string
          created_index_name: string | null
          estimated_impact: string | null
          existing_similar_index: string | null
          id: string
          index_type: string
          reason: string
          related_query: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          risk_level: string
          status: string
          table_name: string
        }
        Insert: {
          columns: string[]
          created_at?: string
          created_index_name?: string | null
          estimated_impact?: string | null
          existing_similar_index?: string | null
          id?: string
          index_type?: string
          reason: string
          related_query?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          status?: string
          table_name: string
        }
        Update: {
          columns?: string[]
          created_at?: string
          created_index_name?: string | null
          estimated_impact?: string | null
          existing_similar_index?: string | null
          id?: string
          index_type?: string
          reason?: string
          related_query?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          status?: string
          table_name?: string
        }
        Relationships: []
      }
      database_maintenance_backups: {
        Row: {
          backup_type: string
          checksum_sha256: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          finished_at: string | null
          id: string
          include_storage: boolean
          related_export_package_id: string | null
          status: string
        }
        Insert: {
          backup_type?: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          include_storage?: boolean
          related_export_package_id?: string | null
          status?: string
        }
        Update: {
          backup_type?: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          include_storage?: boolean
          related_export_package_id?: string | null
          status?: string
        }
        Relationships: []
      }
      database_maintenance_runs: {
        Row: {
          backup_id: string | null
          created_by: string | null
          database_size_after: number | null
          database_size_before: number | null
          error_message: string | null
          finished_at: string | null
          id: string
          indexes_created: Json
          maintenance_type: string
          report_json: Json | null
          reusable_space_after: number | null
          reusable_space_before: number | null
          started_at: string
          status: string
          tables_analyzed: Json
          tables_vacuumed: Json
          warnings: Json
        }
        Insert: {
          backup_id?: string | null
          created_by?: string | null
          database_size_after?: number | null
          database_size_before?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          indexes_created?: Json
          maintenance_type: string
          report_json?: Json | null
          reusable_space_after?: number | null
          reusable_space_before?: number | null
          started_at?: string
          status?: string
          tables_analyzed?: Json
          tables_vacuumed?: Json
          warnings?: Json
        }
        Update: {
          backup_id?: string | null
          created_by?: string | null
          database_size_after?: number | null
          database_size_before?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          indexes_created?: Json
          maintenance_type?: string
          report_json?: Json | null
          reusable_space_after?: number | null
          reusable_space_before?: number | null
          started_at?: string
          status?: string
          tables_analyzed?: Json
          tables_vacuumed?: Json
          warnings?: Json
        }
        Relationships: [
          {
            foreignKeyName: "database_maintenance_runs_backup_id_fkey"
            columns: ["backup_id"]
            isOneToOne: false
            referencedRelation: "database_maintenance_backups"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      dns_check_logs: {
        Row: {
          checked_at: string | null
          checked_by: string | null
          domain_checked: string
          error_message: string | null
          expected_value: string | null
          found_values: string[] | null
          found_values_normalized: string[] | null
          found_values_original: string[] | null
          id: string
          record_type: string
          status: string
        }
        Insert: {
          checked_at?: string | null
          checked_by?: string | null
          domain_checked: string
          error_message?: string | null
          expected_value?: string | null
          found_values?: string[] | null
          found_values_normalized?: string[] | null
          found_values_original?: string[] | null
          id?: string
          record_type: string
          status: string
        }
        Update: {
          checked_at?: string | null
          checked_by?: string | null
          domain_checked?: string
          error_message?: string | null
          expected_value?: string | null
          found_values?: string[] | null
          found_values_normalized?: string[] | null
          found_values_original?: string[] | null
          id?: string
          record_type?: string
          status?: string
        }
        Relationships: []
      }
      email_notifications_settings: {
        Row: {
          created_at: string
          description: string | null
          event_type: string
          id: string
          is_enabled: boolean
          sender_email: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          event_type: string
          id?: string
          is_enabled?: boolean
          sender_email?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          event_type?: string
          id?: string
          is_enabled?: boolean
          sender_email?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      email_provider_audit_logs: {
        Row: {
          action_type: string
          actor_email: string | null
          actor_user_id: string | null
          context: string | null
          created_at: string
          error_message: string | null
          function_name: string | null
          id: string
          metadata: Json
          new_enabled: boolean | null
          new_provider: string | null
          old_enabled: boolean | null
          old_provider: string | null
          provider_effective: string | null
          rule_id: string | null
          scope: string
          status: string
        }
        Insert: {
          action_type: string
          actor_email?: string | null
          actor_user_id?: string | null
          context?: string | null
          created_at?: string
          error_message?: string | null
          function_name?: string | null
          id?: string
          metadata?: Json
          new_enabled?: boolean | null
          new_provider?: string | null
          old_enabled?: boolean | null
          old_provider?: string | null
          provider_effective?: string | null
          rule_id?: string | null
          scope?: string
          status?: string
        }
        Update: {
          action_type?: string
          actor_email?: string | null
          actor_user_id?: string | null
          context?: string | null
          created_at?: string
          error_message?: string | null
          function_name?: string | null
          id?: string
          metadata?: Json
          new_enabled?: boolean | null
          new_provider?: string | null
          old_enabled?: boolean | null
          old_provider?: string | null
          provider_effective?: string | null
          rule_id?: string | null
          scope?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_provider_audit_logs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "email_routing_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      email_queue: {
        Row: {
          attempts: number | null
          created_at: string
          credential_entry_id: string | null
          error_message: string | null
          from_email: string
          id: string
          last_error: string | null
          max_attempts: number | null
          next_retry_at: string | null
          notification_type: string | null
          payload: Json | null
          provider: string
          recipient_email: string
          recipient_name: string | null
          related_ticket_id: string | null
          related_user_id: string | null
          sent_at: string | null
          status: string
          subject: string
          template_name: string
          updated_at: string
        }
        Insert: {
          attempts?: number | null
          created_at?: string
          credential_entry_id?: string | null
          error_message?: string | null
          from_email?: string
          id?: string
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          notification_type?: string | null
          payload?: Json | null
          provider?: string
          recipient_email: string
          recipient_name?: string | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status?: string
          subject: string
          template_name: string
          updated_at?: string
        }
        Update: {
          attempts?: number | null
          created_at?: string
          credential_entry_id?: string | null
          error_message?: string | null
          from_email?: string
          id?: string
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          notification_type?: string | null
          payload?: Json | null
          provider?: string
          recipient_email?: string
          recipient_name?: string | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          template_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_queue_credential_entry_id_fkey"
            columns: ["credential_entry_id"]
            isOneToOne: false
            referencedRelation: "credential_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      email_routing_rules: {
        Row: {
          category: string
          context: string
          created_at: string
          description: string | null
          enabled: boolean
          from_email: string | null
          from_name: string | null
          function_name: string
          id: string
          is_auth_related: boolean
          provider_configured: string
          requires_confirmation_for_change: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string
          context: string
          created_at?: string
          description?: string | null
          enabled?: boolean
          from_email?: string | null
          from_name?: string | null
          function_name: string
          id?: string
          is_auth_related?: boolean
          provider_configured?: string
          requires_confirmation_for_change?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          context?: string
          created_at?: string
          description?: string | null
          enabled?: boolean
          from_email?: string | null
          from_name?: string | null
          function_name?: string
          id?: string
          is_auth_related?: boolean
          provider_configured?: string
          requires_confirmation_for_change?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_logs: {
        Row: {
          context: string | null
          created_at: string
          email_to: string | null
          error_message: string | null
          from_email: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          provider: string | null
          recipient_email: string
          related_ticket_id: string | null
          related_user_id: string | null
          sent_at: string | null
          status: string
          subject: string | null
          template_name: string
        }
        Insert: {
          context?: string | null
          created_at?: string
          email_to?: string | null
          error_message?: string | null
          from_email?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          provider?: string | null
          recipient_email: string
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status: string
          subject?: string | null
          template_name: string
        }
        Update: {
          context?: string | null
          created_at?: string
          email_to?: string | null
          error_message?: string | null
          from_email?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          provider?: string | null
          recipient_email?: string
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      email_verification_codes: {
        Row: {
          attempts: number | null
          code_hash: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          used: boolean | null
          used_at: string | null
          user_id: string | null
        }
        Insert: {
          attempts?: number | null
          code_hash: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          used?: boolean | null
          used_at?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number | null
          code_hash?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          used?: boolean | null
          used_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      export_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          current_step: string | null
          error_message: string | null
          file_name: string | null
          file_url: string | null
          finished_at: string | null
          id: string
          installer_type: string | null
          job_type: string
          progress: number | null
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          current_step?: string | null
          error_message?: string | null
          file_name?: string | null
          file_url?: string | null
          finished_at?: string | null
          id?: string
          installer_type?: string | null
          job_type: string
          progress?: number | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_step?: string | null
          error_message?: string | null
          file_name?: string | null
          file_url?: string | null
          finished_at?: string | null
          id?: string
          installer_type?: string | null
          job_type?: string
          progress?: number | null
          status?: string
        }
        Relationships: []
      }
      export_packages: {
        Row: {
          created_at: string
          error_message: string | null
          expires_at: string | null
          file_name: string
          file_path: string | null
          file_size: number | null
          file_url: string | null
          generated_by: string | null
          id: string
          installer_type: string | null
          package_type: string
          status: string
          validation_status: string | null
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          file_name: string
          file_path?: string | null
          file_size?: number | null
          file_url?: string | null
          generated_by?: string | null
          id?: string
          installer_type?: string | null
          package_type: string
          status?: string
          validation_status?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          file_name?: string
          file_path?: string | null
          file_size?: number | null
          file_url?: string | null
          generated_by?: string | null
          id?: string
          installer_type?: string | null
          package_type?: string
          status?: string
          validation_status?: string | null
        }
        Relationships: []
      }
      external_settings: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          key_name: string
          key_value: string
          provider: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          key_name: string
          key_value: string
          provider?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          key_name?: string
          key_value?: string
          provider?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      feature_releases: {
        Row: {
          created_by: string | null
          key: string
          label: string | null
          released_at: string
          ttl_hours: number
        }
        Insert: {
          created_by?: string | null
          key: string
          label?: string | null
          released_at?: string
          ttl_hours?: number
        }
        Update: {
          created_by?: string | null
          key?: string
          label?: string | null
          released_at?: string
          ttl_hours?: number
        }
        Relationships: []
      }
      help_ai_guides: {
        Row: {
          content: string
          created_at: string
          generated_by: string | null
          id: string
          title: string
          topic: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          generated_by?: string | null
          id?: string
          title: string
          topic: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          generated_by?: string | null
          id?: string
          title?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      help_articles: {
        Row: {
          active: boolean | null
          category: string
          content: string
          created_at: string
          id: string
          profile: string[] | null
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean | null
          category: string
          content: string
          created_at?: string
          id?: string
          profile?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean | null
          category?: string
          content?: string
          created_at?: string
          id?: string
          profile?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      help_guide_feedback: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          rating: number
          topic: string
          user_id: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          topic: string
          user_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          topic?: string
          user_id?: string | null
        }
        Relationships: []
      }
      help_tooltips: {
        Row: {
          active: boolean | null
          created_at: string
          description: string
          element_key: string
          how_to_use: string | null
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean | null
          created_at?: string
          description: string
          element_key: string
          how_to_use?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean | null
          created_at?: string
          description?: string
          element_key?: string
          how_to_use?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      help_tutorial_steps: {
        Row: {
          active: boolean | null
          animation_type: string | null
          created_at: string
          description: string
          id: string
          profile: string[] | null
          step_order: number
          target_element: string | null
          title: string
          tutorial_key: string
          updated_at: string
        }
        Insert: {
          active?: boolean | null
          animation_type?: string | null
          created_at?: string
          description: string
          id?: string
          profile?: string[] | null
          step_order: number
          target_element?: string | null
          title: string
          tutorial_key: string
          updated_at?: string
        }
        Update: {
          active?: boolean | null
          animation_type?: string | null
          created_at?: string
          description?: string
          id?: string
          profile?: string[] | null
          step_order?: number
          target_element?: string | null
          title?: string
          tutorial_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      in_app_notifications: {
        Row: {
          content: string
          created_at: string | null
          event_key: string | null
          id: string
          read_at: string | null
          related_id: string | null
          title: string
          type_id: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          event_key?: string | null
          id?: string
          read_at?: string | null
          related_id?: string | null
          title: string
          type_id?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          event_key?: string | null
          id?: string
          read_at?: string | null
          related_id?: string | null
          title?: string
          type_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "in_app_notifications_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "notification_types"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_group_members: {
        Row: {
          created_at: string
          group_id: string | null
          id: string
          participant_id: string | null
        }
        Insert: {
          created_at?: string
          group_id?: string | null
          id?: string
          participant_id?: string | null
        }
        Update: {
          created_at?: string
          group_id?: string | null
          id?: string
          participant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "internal_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "internal_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "internal_group_members_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "internal_group_members_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_articles: {
        Row: {
          author_id: string | null
          category_id: string | null
          content: string
          created_at: string
          helpful_count: number
          id: string
          is_public: boolean
          is_published: boolean
          not_helpful_count: number
          source_ticket_id: string | null
          source_ticket_number: string | null
          status: string | null
          tags: string[]
          title: string
          updated_at: string
          views_count: number
        }
        Insert: {
          author_id?: string | null
          category_id?: string | null
          content: string
          created_at?: string
          helpful_count?: number
          id?: string
          is_public?: boolean
          is_published?: boolean
          not_helpful_count?: number
          source_ticket_id?: string | null
          source_ticket_number?: string | null
          status?: string | null
          tags?: string[]
          title: string
          updated_at?: string
          views_count?: number
        }
        Update: {
          author_id?: string | null
          category_id?: string | null
          content?: string
          created_at?: string
          helpful_count?: number
          id?: string
          is_public?: boolean
          is_published?: boolean
          not_helpful_count?: number
          source_ticket_id?: string | null
          source_ticket_number?: string | null
          status?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "knowledge_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      knowledge_comments: {
        Row: {
          article_id: string
          content: string
          created_at: string
          id: string
          is_suggestion: boolean | null
          updated_at: string
          user_id: string
        }
        Insert: {
          article_id: string
          content: string
          created_at?: string
          id?: string
          is_suggestion?: boolean | null
          updated_at?: string
          user_id: string
        }
        Update: {
          article_id?: string
          content?: string
          created_at?: string
          id?: string
          is_suggestion?: boolean | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_comments_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_audit_log: {
        Row: {
          correlation_id: string
          duration_ms: number | null
          error_message: string | null
          finished_at: string | null
          id: string
          initiated_by: string | null
          operation: string
          params: Json
          result: Json
          started_at: string
          status: string
        }
        Insert: {
          correlation_id: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          operation: string
          params?: Json
          result?: Json
          started_at?: string
          status: string
        }
        Update: {
          correlation_id?: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          initiated_by?: string | null
          operation?: string
          params?: Json
          result?: Json
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      microsoft_365_group_mappings: {
        Row: {
          created_at: string | null
          id: string
          internal_role: string
          microsoft_group_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          internal_role: string
          microsoft_group_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          internal_role?: string
          microsoft_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "microsoft_365_group_mappings_microsoft_group_id_fkey"
            columns: ["microsoft_group_id"]
            isOneToOne: false
            referencedRelation: "microsoft_365_groups"
            referencedColumns: ["microsoft_group_id"]
          },
        ]
      }
      microsoft_365_groups: {
        Row: {
          created_at: string | null
          description: string | null
          display_name: string
          id: string
          microsoft_group_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          display_name: string
          id?: string
          microsoft_group_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          display_name?: string
          id?: string
          microsoft_group_id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      microsoft_365_import_history: {
        Row: {
          created_at: string | null
          error_message: string | null
          id: string
          imported_by: string | null
          status: string
          users_count: number
        }
        Insert: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          imported_by?: string | null
          status: string
          users_count: number
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          imported_by?: string | null
          status?: string
          users_count?: number
        }
        Relationships: []
      }
      microsoft_365_settings: {
        Row: {
          allowed_domains: string[] | null
          auto_sync_enabled: boolean | null
          client_id: string
          client_secret: string
          created_at: string | null
          id: string
          last_sync_at: string | null
          master_admin_data: string | null
          master_password_hash: string | null
          sync_interval_minutes: number | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          allowed_domains?: string[] | null
          auto_sync_enabled?: boolean | null
          client_id: string
          client_secret: string
          created_at?: string | null
          id?: string
          last_sync_at?: string | null
          master_admin_data?: string | null
          master_password_hash?: string | null
          sync_interval_minutes?: number | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          allowed_domains?: string[] | null
          auto_sync_enabled?: boolean | null
          client_id?: string
          client_secret?: string
          created_at?: string | null
          id?: string
          last_sync_at?: string | null
          master_admin_data?: string | null
          master_password_hash?: string | null
          sync_interval_minutes?: number | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      microsoft_365_sync_history: {
        Row: {
          created_at: string | null
          domain: string | null
          error_message: string | null
          executed_by: string | null
          execution_time_ms: number | null
          id: string
          status: string
          total_found: number | null
          total_ignored: number | null
          total_imported: number | null
          total_updated: number | null
        }
        Insert: {
          created_at?: string | null
          domain?: string | null
          error_message?: string | null
          executed_by?: string | null
          execution_time_ms?: number | null
          id?: string
          status: string
          total_found?: number | null
          total_ignored?: number | null
          total_imported?: number | null
          total_updated?: number | null
        }
        Update: {
          created_at?: string | null
          domain?: string | null
          error_message?: string | null
          executed_by?: string | null
          execution_time_ms?: number | null
          id?: string
          status?: string
          total_found?: number | null
          total_ignored?: number | null
          total_imported?: number | null
          total_updated?: number | null
        }
        Relationships: []
      }
      new_ticket_warning_views: {
        Row: {
          acknowledged_at: string
          created_at: string
          id: string
          user_agent: string | null
          user_id: string
          view_number: number
        }
        Insert: {
          acknowledged_at?: string
          created_at?: string
          id?: string
          user_agent?: string | null
          user_id: string
          view_number: number
        }
        Update: {
          acknowledged_at?: string
          created_at?: string
          id?: string
          user_agent?: string | null
          user_id?: string
          view_number?: number
        }
        Relationships: []
      }
      notification_delivery_queue: {
        Row: {
          attempts: number
          created_at: string
          event_key: string | null
          id: string
          last_error: string | null
          max_attempts: number
          next_retry_at: string | null
          notification_type: string
          payload: Json
          recipient_email: string
          report_id: string | null
          status: string
          ticket_id: string | null
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          event_key?: string | null
          id?: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          notification_type: string
          payload?: Json
          recipient_email: string
          report_id?: string | null
          status?: string
          ticket_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          event_key?: string | null
          id?: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          notification_type?: string
          payload?: Json
          recipient_email?: string
          report_id?: string | null
          status?: string
          ticket_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      notification_logs: {
        Row: {
          created_at: string | null
          error_message: string | null
          event_key: string | null
          event_type: string
          id: string
          recipient: string | null
          status: string | null
          ticket_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          error_message?: string | null
          event_key?: string | null
          event_type: string
          id?: string
          recipient?: string | null
          status?: string | null
          ticket_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          event_key?: string | null
          event_type?: string
          id?: string
          recipient?: string | null
          status?: string | null
          ticket_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_send_jobs: {
        Row: {
          context: string | null
          created_at: string
          created_by: string | null
          email_log_id: string | null
          error_message: string | null
          finished_at: string | null
          html: string | null
          id: string
          kind: string
          metadata: Json
          recipient_email: string
          rendered_variables: Json
          retry_count: number
          retry_of: string | null
          scenario_id: string | null
          started_at: string | null
          status: string
          subject: string | null
          template_event_key: string | null
          template_id: string | null
          template_name: string | null
          updated_at: string
        }
        Insert: {
          context?: string | null
          created_at?: string
          created_by?: string | null
          email_log_id?: string | null
          error_message?: string | null
          finished_at?: string | null
          html?: string | null
          id?: string
          kind: string
          metadata?: Json
          recipient_email: string
          rendered_variables?: Json
          retry_count?: number
          retry_of?: string | null
          scenario_id?: string | null
          started_at?: string | null
          status?: string
          subject?: string | null
          template_event_key?: string | null
          template_id?: string | null
          template_name?: string | null
          updated_at?: string
        }
        Update: {
          context?: string | null
          created_at?: string
          created_by?: string | null
          email_log_id?: string | null
          error_message?: string | null
          finished_at?: string | null
          html?: string | null
          id?: string
          kind?: string
          metadata?: Json
          recipient_email?: string
          rendered_variables?: Json
          retry_count?: number
          retry_of?: string | null
          scenario_id?: string | null
          started_at?: string | null
          status?: string
          subject?: string | null
          template_event_key?: string | null
          template_id?: string | null
          template_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_send_jobs_retry_of_fkey"
            columns: ["retry_of"]
            isOneToOne: false
            referencedRelation: "notification_send_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_template_audit_logs: {
        Row: {
          action: string
          actor_email: string | null
          actor_user_id: string | null
          changed_fields: string[] | null
          created_at: string
          diff: Json | null
          id: string
          metadata: Json | null
          template_event_key: string | null
          template_id: string | null
        }
        Insert: {
          action: string
          actor_email?: string | null
          actor_user_id?: string | null
          changed_fields?: string[] | null
          created_at?: string
          diff?: Json | null
          id?: string
          metadata?: Json | null
          template_event_key?: string | null
          template_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_user_id?: string | null
          changed_fields?: string[] | null
          created_at?: string
          diff?: Json | null
          id?: string
          metadata?: Json | null
          template_event_key?: string | null
          template_id?: string | null
        }
        Relationships: []
      }
      notification_template_render_warnings: {
        Row: {
          context: string | null
          created_at: string
          id: string
          metadata: Json | null
          missing_variables: string[] | null
          related_ticket_id: string | null
          related_user_id: string | null
          template_event_key: string | null
          template_id: string | null
        }
        Insert: {
          context?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          missing_variables?: string[] | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          template_event_key?: string | null
          template_id?: string | null
        }
        Update: {
          context?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          missing_variables?: string[] | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          template_event_key?: string | null
          template_id?: string | null
        }
        Relationships: []
      }
      notification_types: {
        Row: {
          description: string | null
          id: string
          name: string
        }
        Insert: {
          description?: string | null
          id: string
          name: string
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          credential_entry_id: string | null
          event_key: string | null
          id: string
          is_read: boolean
          link: string | null
          message: string | null
          metadata: Json | null
          priority: string | null
          recipient_email: string | null
          recipient_role: string | null
          report_id: string | null
          ticket_id: string | null
          title: string
          type: string | null
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          credential_entry_id?: string | null
          event_key?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string | null
          metadata?: Json | null
          priority?: string | null
          recipient_email?: string | null
          recipient_role?: string | null
          report_id?: string | null
          ticket_id?: string | null
          title: string
          type?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          credential_entry_id?: string | null
          event_key?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string | null
          metadata?: Json | null
          priority?: string | null
          recipient_email?: string | null
          recipient_role?: string | null
          report_id?: string | null
          ticket_id?: string | null
          title?: string
          type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_credential_entry_id_fkey"
            columns: ["credential_entry_id"]
            isOneToOne: false
            referencedRelation: "credential_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      onedrive_upload_queue: {
        Row: {
          attachment_id: string | null
          attempts: number
          bucket_name: string
          comment_id: string | null
          correlation_id: string | null
          created_at: string
          created_by: string | null
          feature_key: string
          file_name: string
          file_size: number | null
          folder_template: string | null
          id: string
          last_error: string | null
          last_error_code: string | null
          max_attempts: number
          mime_type: string | null
          next_attempt_at: string
          status: string
          storage_path: string
          target_path: string | null
          ticket_id: string | null
          updated_at: string
        }
        Insert: {
          attachment_id?: string | null
          attempts?: number
          bucket_name?: string
          comment_id?: string | null
          correlation_id?: string | null
          created_at?: string
          created_by?: string | null
          feature_key: string
          file_name: string
          file_size?: number | null
          folder_template?: string | null
          id?: string
          last_error?: string | null
          last_error_code?: string | null
          max_attempts?: number
          mime_type?: string | null
          next_attempt_at?: string
          status?: string
          storage_path: string
          target_path?: string | null
          ticket_id?: string | null
          updated_at?: string
        }
        Update: {
          attachment_id?: string | null
          attempts?: number
          bucket_name?: string
          comment_id?: string | null
          correlation_id?: string | null
          created_at?: string
          created_by?: string | null
          feature_key?: string
          file_name?: string
          file_size?: number | null
          folder_template?: string | null
          id?: string
          last_error?: string | null
          last_error_code?: string | null
          max_attempts?: number
          mime_type?: string | null
          next_attempt_at?: string
          status?: string
          storage_path?: string
          target_path?: string | null
          ticket_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onedrive_upload_queue_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "ticket_attachments"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          created_at: string | null
          department: string | null
          email: string
          email_login: string | null
          full_name: string
          id: string
          internal_role: string | null
          is_active_microsoft: boolean | null
          is_active_system: boolean | null
          job_title: string | null
          last_login_at: string | null
          last_sync_at: string | null
          location: string | null
          microsoft_user_id: string | null
          mobile_whatsapp: string | null
          notify_email: boolean | null
          notify_whatsapp: boolean | null
          origin: string | null
          phone: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          department?: string | null
          email: string
          email_login?: string | null
          full_name: string
          id?: string
          internal_role?: string | null
          is_active_microsoft?: boolean | null
          is_active_system?: boolean | null
          job_title?: string | null
          last_login_at?: string | null
          last_sync_at?: string | null
          location?: string | null
          microsoft_user_id?: string | null
          mobile_whatsapp?: string | null
          notify_email?: boolean | null
          notify_whatsapp?: boolean | null
          origin?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          department?: string | null
          email?: string
          email_login?: string | null
          full_name?: string
          id?: string
          internal_role?: string | null
          is_active_microsoft?: boolean | null
          is_active_system?: boolean | null
          job_title?: string | null
          last_login_at?: string | null
          last_sync_at?: string | null
          location?: string | null
          microsoft_user_id?: string | null
          mobile_whatsapp?: string | null
          notify_email?: boolean | null
          notify_whatsapp?: boolean | null
          origin?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      profile_save_logs: {
        Row: {
          context: string | null
          created_at: string | null
          error_message: string | null
          id: string
          payload: Json | null
          user_id: string | null
        }
        Insert: {
          context?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          user_id?: string | null
        }
        Update: {
          context?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          can_edit_credentials: boolean | null
          created_at: string
          department_id: string | null
          email: string
          email_confirmed: boolean | null
          email_confirmed_at: string | null
          force_password_change: boolean | null
          full_name: string
          id: string
          is_active: boolean
          is_technical: boolean | null
          job_title: string | null
          last_login_at: string | null
          last_notification_seen_at: string | null
          last_notification_sound_at: string | null
          last_recovery_request_at: string | null
          last_ticket_titles: string[]
          last_welcome_viewed_at: string | null
          location_unit: string | null
          microsoft_user_id: string | null
          notification_sound_enabled: boolean
          patrimony: string | null
          phone: string | null
          provider: string | null
          recovery_month_index: number | null
          recovery_requests_this_month: number | null
          role: string | null
          show_help_tooltips: boolean | null
          status: string | null
          tenant_id: string | null
          updated_at: string
          user_notification_prefs: Json | null
        }
        Insert: {
          avatar_url?: string | null
          can_edit_credentials?: boolean | null
          created_at?: string
          department_id?: string | null
          email: string
          email_confirmed?: boolean | null
          email_confirmed_at?: string | null
          force_password_change?: boolean | null
          full_name?: string
          id: string
          is_active?: boolean
          is_technical?: boolean | null
          job_title?: string | null
          last_login_at?: string | null
          last_notification_seen_at?: string | null
          last_notification_sound_at?: string | null
          last_recovery_request_at?: string | null
          last_ticket_titles?: string[]
          last_welcome_viewed_at?: string | null
          location_unit?: string | null
          microsoft_user_id?: string | null
          notification_sound_enabled?: boolean
          patrimony?: string | null
          phone?: string | null
          provider?: string | null
          recovery_month_index?: number | null
          recovery_requests_this_month?: number | null
          role?: string | null
          show_help_tooltips?: boolean | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_notification_prefs?: Json | null
        }
        Update: {
          avatar_url?: string | null
          can_edit_credentials?: boolean | null
          created_at?: string
          department_id?: string | null
          email?: string
          email_confirmed?: boolean | null
          email_confirmed_at?: string | null
          force_password_change?: boolean | null
          full_name?: string
          id?: string
          is_active?: boolean
          is_technical?: boolean | null
          job_title?: string | null
          last_login_at?: string | null
          last_notification_seen_at?: string | null
          last_notification_sound_at?: string | null
          last_recovery_request_at?: string | null
          last_ticket_titles?: string[]
          last_welcome_viewed_at?: string | null
          location_unit?: string | null
          microsoft_user_id?: string | null
          notification_sound_enabled?: boolean
          patrimony?: string | null
          phone?: string | null
          provider?: string | null
          recovery_month_index?: number | null
          recovery_requests_this_month?: number | null
          role?: string | null
          show_help_tooltips?: boolean | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_notification_prefs?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_fk"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          key: string
          updated_at: string
          window_start: number
        }
        Insert: {
          bucket: string
          hits?: number
          key: string
          updated_at?: string
          window_start: number
        }
        Update: {
          bucket?: string
          hits?: number
          key?: string
          updated_at?: string
          window_start?: number
        }
        Relationships: []
      }
      report_exports: {
        Row: {
          created_at: string
          data_types: string[]
          filters: Json
          id: string
          period_days: number
          summary: Json
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          data_types?: string[]
          filters?: Json
          id?: string
          period_days: number
          summary?: Json
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          data_types?: string[]
          filters?: Json
          id?: string
          period_days?: number
          summary?: Json
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      role_menu_permissions: {
        Row: {
          allowed: boolean
          menu_key: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allowed?: boolean
          menu_key: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed?: boolean
          menu_key?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      security_alerts: {
        Row: {
          created_at: string | null
          details: Json | null
          id: string
          reason: string
          resolved: boolean | null
          severity: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          details?: Json | null
          id?: string
          reason: string
          resolved?: boolean | null
          severity?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          details?: Json | null
          id?: string
          reason?: string
          resolved?: boolean | null
          severity?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      security_audit_findings: {
        Row: {
          audit_run_id: string | null
          category: string
          created_at: string
          due_date: string | null
          evidence: string | null
          finding_code: string
          id: string
          owner: string | null
          priority: string
          recommendation: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          audit_run_id?: string | null
          category: string
          created_at?: string
          due_date?: string | null
          evidence?: string | null
          finding_code: string
          id?: string
          owner?: string | null
          priority: string
          recommendation?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          audit_run_id?: string | null
          category?: string
          created_at?: string
          due_date?: string | null
          evidence?: string | null
          finding_code?: string
          id?: string
          owner?: string | null
          priority?: string
          recommendation?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "security_audit_findings_audit_run_id_fkey"
            columns: ["audit_run_id"]
            isOneToOne: false
            referencedRelation: "security_audit_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_remediation_logs: {
        Row: {
          action: string
          executed_at: string
          executed_by: string | null
          files_changed: string[] | null
          finding_id: string
          id: string
          new_status: string | null
          notes: string | null
          old_status: string | null
        }
        Insert: {
          action: string
          executed_at?: string
          executed_by?: string | null
          files_changed?: string[] | null
          finding_id: string
          id?: string
          new_status?: string | null
          notes?: string | null
          old_status?: string | null
        }
        Update: {
          action?: string
          executed_at?: string
          executed_by?: string | null
          files_changed?: string[] | null
          finding_id?: string
          id?: string
          new_status?: string | null
          notes?: string | null
          old_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "security_audit_remediation_logs_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "security_audit_findings"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_runs: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          mode: string
          p0_count: number
          p1_count: number
          p2_count: number
          p3_count: number
          report_url: string | null
          schedule_id: string | null
          started_at: string
          status: string
          summary: string | null
          total_findings: number
          triggered_by: string | null
        }
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          mode?: string
          p0_count?: number
          p1_count?: number
          p2_count?: number
          p3_count?: number
          report_url?: string | null
          schedule_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          total_findings?: number
          triggered_by?: string | null
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          mode?: string
          p0_count?: number
          p1_count?: number
          p2_count?: number
          p3_count?: number
          report_url?: string | null
          schedule_id?: string | null
          started_at?: string
          status?: string
          summary?: string | null
          total_findings?: number
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "security_audit_runs_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "security_audit_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_schedules: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          day_rule: string
          frequency: string
          id: string
          name: string
          notify_admins: boolean
          require_admin_approval: boolean
          scope: Json
          time_of_day: string
          timezone: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          day_rule?: string
          frequency?: string
          id?: string
          name: string
          notify_admins?: boolean
          require_admin_approval?: boolean
          scope?: Json
          time_of_day?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          day_rule?: string
          frequency?: string
          id?: string
          name?: string
          notify_admins?: boolean
          require_admin_approval?: boolean
          scope?: Json
          time_of_day?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      sla_audit_logs: {
        Row: {
          admin_user_id: string | null
          ai_confidence: number | null
          created_at: string
          event: string
          id: string
          metadata: Json | null
          new_due_at: string | null
          new_urgency: string | null
          old_due_at: string | null
          old_urgency: string | null
          reason: string | null
          source: string | null
          ticket_id: string | null
          user_id: string | null
        }
        Insert: {
          admin_user_id?: string | null
          ai_confidence?: number | null
          created_at?: string
          event: string
          id?: string
          metadata?: Json | null
          new_due_at?: string | null
          new_urgency?: string | null
          old_due_at?: string | null
          old_urgency?: string | null
          reason?: string | null
          source?: string | null
          ticket_id?: string | null
          user_id?: string | null
        }
        Update: {
          admin_user_id?: string | null
          ai_confidence?: number | null
          created_at?: string
          event?: string
          id?: string
          metadata?: Json | null
          new_due_at?: string | null
          new_urgency?: string | null
          old_due_at?: string | null
          old_urgency?: string | null
          reason?: string | null
          source?: string | null
          ticket_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      sla_business_hours: {
        Row: {
          created_at: string
          day_of_week: number
          end_time: string | null
          id: string
          is_active: boolean
          start_time: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          day_of_week: number
          end_time?: string | null
          id?: string
          is_active?: boolean
          start_time?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          end_time?: string | null
          id?: string
          is_active?: boolean
          start_time?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sla_holidays: {
        Row: {
          created_at: string
          description: string | null
          holiday_date: string
          id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          holiday_date: string
          id?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          holiday_date?: string
          id?: string
        }
        Relationships: []
      }
      sla_settings: {
        Row: {
          ai_classification_enabled: boolean
          ai_min_confidence: number
          allow_user_override_ai: boolean
          created_at: string
          high_priority_popup_enabled: boolean
          id: string
          near_due_threshold_percent: number
          notify_requester_on_admin_change: boolean
          recalculate_on_urgency_change: boolean
          singleton: boolean
          updated_at: string
        }
        Insert: {
          ai_classification_enabled?: boolean
          ai_min_confidence?: number
          allow_user_override_ai?: boolean
          created_at?: string
          high_priority_popup_enabled?: boolean
          id?: string
          near_due_threshold_percent?: number
          notify_requester_on_admin_change?: boolean
          recalculate_on_urgency_change?: boolean
          singleton?: boolean
          updated_at?: string
        }
        Update: {
          ai_classification_enabled?: boolean
          ai_min_confidence?: number
          allow_user_override_ai?: boolean
          created_at?: string
          high_priority_popup_enabled?: boolean
          id?: string
          near_due_threshold_percent?: number
          notify_requester_on_admin_change?: boolean
          recalculate_on_urgency_change?: boolean
          singleton?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      sla_urgency_levels: {
        Row: {
          color: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          key: string
          legend: string | null
          name: string
          sla_hours: number
          updated_at: string
        }
        Insert: {
          color: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          key: string
          legend?: string | null
          name: string
          sla_hours: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          key?: string
          legend?: string | null
          name?: string
          sla_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      sso_settings: {
        Row: {
          acs_url: string
          active: boolean | null
          app_id: string | null
          configured_at: string | null
          configured_by: string | null
          created_at: string | null
          domain: string
          entity_id: string
          id: string
          last_test_at: string | null
          metadata_url: string | null
          provider: string
          status: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          acs_url: string
          active?: boolean | null
          app_id?: string | null
          configured_at?: string | null
          configured_by?: string | null
          created_at?: string | null
          domain: string
          entity_id: string
          id?: string
          last_test_at?: string | null
          metadata_url?: string | null
          provider?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          acs_url?: string
          active?: boolean | null
          app_id?: string | null
          configured_at?: string | null
          configured_by?: string | null
          created_at?: string | null
          domain?: string
          entity_id?: string
          id?: string
          last_test_at?: string | null
          metadata_url?: string | null
          provider?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      sso_test_logs: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          message: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          message?: string | null
          status: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          message?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      storage_audit_logs: {
        Row: {
          actor_user_id: string | null
          correlation_id: string | null
          created_at: string
          drive_item_id: string | null
          duration_ms: number | null
          error_code: string | null
          event_type: string
          folder_path: string | null
          id: string
          message: string | null
          provider: string | null
          related_entity_id: string | null
          related_entity_type: string | null
        }
        Insert: {
          actor_user_id?: string | null
          correlation_id?: string | null
          created_at?: string
          drive_item_id?: string | null
          duration_ms?: number | null
          error_code?: string | null
          event_type: string
          folder_path?: string | null
          id?: string
          message?: string | null
          provider?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
        }
        Update: {
          actor_user_id?: string | null
          correlation_id?: string | null
          created_at?: string
          drive_item_id?: string | null
          duration_ms?: number | null
          error_code?: string | null
          event_type?: string
          folder_path?: string | null
          id?: string
          message?: string | null
          provider?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
        }
        Relationships: []
      }
      storage_feature_routes: {
        Row: {
          created_at: string
          enabled: boolean
          feature_key: string
          feature_label: string
          folder_template: string | null
          id: string
          provider: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          feature_key: string
          feature_label: string
          folder_template?: string | null
          id?: string
          provider?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          feature_key?: string
          feature_label?: string
          folder_template?: string | null
          id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      storage_integration_settings: {
        Row: {
          account_label: string | null
          created_at: string
          drive_id: string | null
          fallback_mode: string
          id: string
          last_error: string | null
          last_verified_at: string | null
          provider: string
          root_folder_item_id: string | null
          root_folder_path: string | null
          status: string
          tenant_label: string | null
          updated_at: string
        }
        Insert: {
          account_label?: string | null
          created_at?: string
          drive_id?: string | null
          fallback_mode?: string
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          provider?: string
          root_folder_item_id?: string | null
          root_folder_path?: string | null
          status?: string
          tenant_label?: string | null
          updated_at?: string
        }
        Update: {
          account_label?: string | null
          created_at?: string
          drive_id?: string | null
          fallback_mode?: string
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          provider?: string
          root_folder_item_id?: string | null
          root_folder_path?: string | null
          status?: string
          tenant_label?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      system_alerts: {
        Row: {
          alert_key: string
          created_at: string
          description: string | null
          display_seconds: number
          enabled: boolean
          id: string
          link: string | null
          max_views: number
          show_on_login: boolean
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          alert_key: string
          created_at?: string
          description?: string | null
          display_seconds?: number
          enabled?: boolean
          id?: string
          link?: string | null
          max_views?: number
          show_on_login?: boolean
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          alert_key?: string
          created_at?: string
          description?: string | null
          display_seconds?: number
          enabled?: boolean
          id?: string
          link?: string | null
          max_views?: number
          show_on_login?: boolean
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      system_audit_logs: {
        Row: {
          action: string
          authorized_by_master: boolean | null
          created_at: string
          deletion_reason: string | null
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          authorized_by_master?: boolean | null
          created_at?: string
          deletion_reason?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          authorized_by_master?: boolean | null
          created_at?: string
          deletion_reason?: string | null
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      system_feature_releases: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          expires_after_days: number
          feature_key: string
          id: string
          label: string
          released_at: string
          route: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          expires_after_days?: number
          feature_key: string
          id?: string
          label?: string
          released_at?: string
          route?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          expires_after_days?: number
          feature_key?: string
          id?: string
          label?: string
          released_at?: string
          route?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_issue_report_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_url: string | null
          id: string
          mime_type: string | null
          report_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_url?: string | null
          id?: string
          mime_type?: string | null
          report_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_url?: string | null
          id?: string
          mime_type?: string | null
          report_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_issue_report_attachments_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "system_issue_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      system_issue_report_history: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          event_type: string
          id: string
          new_value: string | null
          old_value: string | null
          report_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_type: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          report_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_type?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_issue_report_history_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "system_issue_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      system_issue_reports: {
        Row: {
          app_version: string | null
          assigned_admin_id: string | null
          browser: string | null
          client_request_id: string | null
          created_at: string
          current_route: string | null
          current_url: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          device: string | null
          id: string
          operating_system: string | null
          priority: Database["public"]["Enums"]["issue_report_priority"]
          report_type: string
          reporter_email: string | null
          reporter_name: string | null
          reporter_role: string | null
          reporter_user_id: string | null
          resolution_notes: string | null
          resolved_at: string | null
          screen_name: string | null
          screen_resolution: string | null
          status: Database["public"]["Enums"]["issue_report_status"]
          title: string
          updated_at: string
        }
        Insert: {
          app_version?: string | null
          assigned_admin_id?: string | null
          browser?: string | null
          client_request_id?: string | null
          created_at?: string
          current_route?: string | null
          current_url?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description: string
          device?: string | null
          id?: string
          operating_system?: string | null
          priority?: Database["public"]["Enums"]["issue_report_priority"]
          report_type: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_role?: string | null
          reporter_user_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          screen_name?: string | null
          screen_resolution?: string | null
          status?: Database["public"]["Enums"]["issue_report_status"]
          title: string
          updated_at?: string
        }
        Update: {
          app_version?: string | null
          assigned_admin_id?: string | null
          browser?: string | null
          client_request_id?: string | null
          created_at?: string
          current_route?: string | null
          current_url?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          device?: string | null
          id?: string
          operating_system?: string | null
          priority?: Database["public"]["Enums"]["issue_report_priority"]
          report_type?: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_role?: string | null
          reporter_user_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          screen_name?: string | null
          screen_resolution?: string | null
          status?: Database["public"]["Enums"]["issue_report_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_logs: {
        Row: {
          context: Json | null
          created_at: string | null
          description: string | null
          event_type: string
          id: string
          module: string
          payload: Json | null
          severity: string | null
          status: string | null
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          context?: Json | null
          created_at?: string | null
          description?: string | null
          event_type: string
          id?: string
          module: string
          payload?: Json | null
          severity?: string | null
          status?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          context?: Json | null
          created_at?: string | null
          description?: string | null
          event_type?: string
          id?: string
          module?: string
          payload?: Json | null
          severity?: string | null
          status?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      system_message_settings: {
        Row: {
          animation_type: string
          message_type: string
          updated_at: string
        }
        Insert: {
          animation_type?: string
          message_type: string
          updated_at?: string
        }
        Update: {
          animation_type?: string
          message_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_notification_settings: {
        Row: {
          id: string
          position: string | null
          speed_factor: number | null
          theme_mode: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          position?: string | null
          speed_factor?: number | null
          theme_mode?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          position?: string | null
          speed_factor?: number | null
          theme_mode?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      system_notification_templates: {
        Row: {
          body_html: string
          channel: string
          created_at: string
          default_body_html: string
          default_subject: string
          display_name: string
          enabled: boolean
          event_key: string
          id: string
          subject: string
          updated_at: string
          variables: Json
        }
        Insert: {
          body_html: string
          channel?: string
          created_at?: string
          default_body_html: string
          default_subject: string
          display_name: string
          enabled?: boolean
          event_key: string
          id?: string
          subject: string
          updated_at?: string
          variables?: Json
        }
        Update: {
          body_html?: string
          channel?: string
          created_at?: string
          default_body_html?: string
          default_subject?: string
          display_name?: string
          enabled?: boolean
          event_key?: string
          id?: string
          subject?: string
          updated_at?: string
          variables?: Json
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string | null
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      technical_groups: {
        Row: {
          coordinator_id: string | null
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          coordinator_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          coordinator_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "technical_groups_coordinator_id_fkey"
            columns: ["coordinator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_attachments: {
        Row: {
          checksum_sha256: string | null
          comment_id: string | null
          created_at: string
          fallback_reason: string | null
          file_name: string
          file_size: number | null
          id: string
          is_internal: boolean
          mime_type: string | null
          onedrive_drive_id: string | null
          onedrive_item_id: string | null
          onedrive_web_url: string | null
          storage_path: string
          storage_provider: string
          storage_provider_effective: string | null
          storage_provider_requested: string | null
          ticket_id: string
          uploader_id: string
        }
        Insert: {
          checksum_sha256?: string | null
          comment_id?: string | null
          created_at?: string
          fallback_reason?: string | null
          file_name: string
          file_size?: number | null
          id?: string
          is_internal?: boolean
          mime_type?: string | null
          onedrive_drive_id?: string | null
          onedrive_item_id?: string | null
          onedrive_web_url?: string | null
          storage_path: string
          storage_provider?: string
          storage_provider_effective?: string | null
          storage_provider_requested?: string | null
          ticket_id: string
          uploader_id: string
        }
        Update: {
          checksum_sha256?: string | null
          comment_id?: string | null
          created_at?: string
          fallback_reason?: string | null
          file_name?: string
          file_size?: number | null
          id?: string
          is_internal?: boolean
          mime_type?: string | null
          onedrive_drive_id?: string | null
          onedrive_item_id?: string | null
          onedrive_web_url?: string | null
          storage_path?: string
          storage_provider?: string
          storage_provider_effective?: string | null
          storage_provider_requested?: string | null
          ticket_id?: string
          uploader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_attachments_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "ticket_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_attachments_uploader_id_fkey"
            columns: ["uploader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_categories: {
        Row: {
          active: boolean | null
          color: string | null
          created_at: string
          default_group_id: string | null
          icon: string | null
          id: string
          name: string
        }
        Insert: {
          active?: boolean | null
          color?: string | null
          created_at?: string
          default_group_id?: string | null
          icon?: string | null
          id?: string
          name: string
        }
        Update: {
          active?: boolean | null
          color?: string | null
          created_at?: string
          default_group_id?: string | null
          icon?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_categories_default_group_id_fkey"
            columns: ["default_group_id"]
            isOneToOne: false
            referencedRelation: "technical_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          ticket_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_deeplink_audit: {
        Row: {
          comment_id: string | null
          created_at: string
          id: string
          source: string
          ticket_id: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          source?: string
          ticket_id: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          source?: string
          ticket_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_deeplink_audit_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_draft_logs: {
        Row: {
          created_at: string
          id: string
          message: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          status: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      ticket_drafts: {
        Row: {
          created_at: string
          data: Json
          id: string
          last_modified: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          data?: Json
          id?: string
          last_modified?: string
          name?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          last_modified?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      ticket_evaluations: {
        Row: {
          classification: string
          created_at: string
          feedback_text: string | null
          id: string
          is_resolved: boolean | null
          pending_reason: string | null
          rating: number
          ticket_id: string
          user_id: string
        }
        Insert: {
          classification: string
          created_at?: string
          feedback_text?: string | null
          id?: string
          is_resolved?: boolean | null
          pending_reason?: string | null
          rating: number
          ticket_id: string
          user_id: string
        }
        Update: {
          classification?: string
          created_at?: string
          feedback_text?: string | null
          id?: string
          is_resolved?: boolean | null
          pending_reason?: string | null
          rating?: number
          ticket_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_evaluations_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: string
          ticket_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ticket_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_history_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_internal_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          ticket_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_internal_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_internal_notes_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_sla: {
        Row: {
          id: string
          priority: Database["public"]["Enums"]["ticket_priority"]
          resolution_minutes: number
          response_minutes: number
          updated_at: string
        }
        Insert: {
          id?: string
          priority: Database["public"]["Enums"]["ticket_priority"]
          resolution_minutes: number
          response_minutes: number
          updated_at?: string
        }
        Update: {
          id?: string
          priority?: Database["public"]["Enums"]["ticket_priority"]
          resolution_minutes?: number
          response_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      ticket_subcategories: {
        Row: {
          active: boolean | null
          category_id: string
          created_at: string
          group_default: string | null
          id: string
          name: string
          priority_default: string | null
          sla_default_hours: number | null
          technician_default_id: string | null
        }
        Insert: {
          active?: boolean | null
          category_id: string
          created_at?: string
          group_default?: string | null
          id?: string
          name: string
          priority_default?: string | null
          sla_default_hours?: number | null
          technician_default_id?: string | null
        }
        Update: {
          active?: boolean | null
          category_id?: string
          created_at?: string
          group_default?: string | null
          id?: string
          name?: string
          priority_default?: string | null
          sla_default_hours?: number | null
          technician_default_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_subcategories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_subjects: {
        Row: {
          created_at: string
          id: string
          subject: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      tickets: {
        Row: {
          asset_id: string | null
          assigned_to: string | null
          atendimento_procedimentos: string | null
          best_contact_time: string | null
          category_id: string | null
          client_request_id: string | null
          closed_at: string | null
          closed_by: string | null
          closed_no_response: boolean
          closure_reason: string | null
          created_at: string
          department_id: string | null
          description: string
          first_response_at: string | null
          group_id: string | null
          id: string
          impact: Database["public"]["Enums"]["ticket_impact"]
          is_draft: boolean
          kb_article_id: string | null
          location: string | null
          no_response_justification: string | null
          on_behalf_of_id: string | null
          opened_by_id: string | null
          priority: Database["public"]["Enums"]["ticket_priority"]
          published_to_kb: boolean
          rating: number | null
          rating_comment: string | null
          requester_full_name: string | null
          requester_job_title: string | null
          requester_phone: string | null
          resolution_due_at: string | null
          resolved_at: string | null
          response_due_at: string | null
          sla_calculated_using_business_hours: boolean | null
          sla_due_at: string | null
          sla_hours: number | null
          sla_started_at: string | null
          sla_status: string | null
          solution: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          subcategory_id: string | null
          tech_opinion: string | null
          ticket_number: string
          time_spent_minutes: number
          title: string
          tried_solutions: string | null
          updated_at: string
          urgency: Database["public"]["Enums"]["ticket_urgency"]
          urgency_admin_change_reason: string | null
          urgency_admin_changed_at: string | null
          urgency_admin_changed_by: string | null
          urgency_admin_reviewed: boolean | null
          urgency_ai_confidence: number | null
          urgency_ai_reason: string | null
          urgency_color: string | null
          urgency_label: string | null
          urgency_selected_by: string | null
          urgency_selected_source: string | null
          urgency_user_confirmed_high_priority: boolean | null
          user_id: string
        }
        Insert: {
          asset_id?: string | null
          assigned_to?: string | null
          atendimento_procedimentos?: string | null
          best_contact_time?: string | null
          category_id?: string | null
          client_request_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          closed_no_response?: boolean
          closure_reason?: string | null
          created_at?: string
          department_id?: string | null
          description: string
          first_response_at?: string | null
          group_id?: string | null
          id?: string
          impact?: Database["public"]["Enums"]["ticket_impact"]
          is_draft?: boolean
          kb_article_id?: string | null
          location?: string | null
          no_response_justification?: string | null
          on_behalf_of_id?: string | null
          opened_by_id?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          published_to_kb?: boolean
          rating?: number | null
          rating_comment?: string | null
          requester_full_name?: string | null
          requester_job_title?: string | null
          requester_phone?: string | null
          resolution_due_at?: string | null
          resolved_at?: string | null
          response_due_at?: string | null
          sla_calculated_using_business_hours?: boolean | null
          sla_due_at?: string | null
          sla_hours?: number | null
          sla_started_at?: string | null
          sla_status?: string | null
          solution?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subcategory_id?: string | null
          tech_opinion?: string | null
          ticket_number: string
          time_spent_minutes?: number
          title: string
          tried_solutions?: string | null
          updated_at?: string
          urgency?: Database["public"]["Enums"]["ticket_urgency"]
          urgency_admin_change_reason?: string | null
          urgency_admin_changed_at?: string | null
          urgency_admin_changed_by?: string | null
          urgency_admin_reviewed?: boolean | null
          urgency_ai_confidence?: number | null
          urgency_ai_reason?: string | null
          urgency_color?: string | null
          urgency_label?: string | null
          urgency_selected_by?: string | null
          urgency_selected_source?: string | null
          urgency_user_confirmed_high_priority?: boolean | null
          user_id: string
        }
        Update: {
          asset_id?: string | null
          assigned_to?: string | null
          atendimento_procedimentos?: string | null
          best_contact_time?: string | null
          category_id?: string | null
          client_request_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          closed_no_response?: boolean
          closure_reason?: string | null
          created_at?: string
          department_id?: string | null
          description?: string
          first_response_at?: string | null
          group_id?: string | null
          id?: string
          impact?: Database["public"]["Enums"]["ticket_impact"]
          is_draft?: boolean
          kb_article_id?: string | null
          location?: string | null
          no_response_justification?: string | null
          on_behalf_of_id?: string | null
          opened_by_id?: string | null
          priority?: Database["public"]["Enums"]["ticket_priority"]
          published_to_kb?: boolean
          rating?: number | null
          rating_comment?: string | null
          requester_full_name?: string | null
          requester_job_title?: string | null
          requester_phone?: string | null
          resolution_due_at?: string | null
          resolved_at?: string | null
          response_due_at?: string | null
          sla_calculated_using_business_hours?: boolean | null
          sla_due_at?: string | null
          sla_hours?: number | null
          sla_started_at?: string | null
          sla_status?: string | null
          solution?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subcategory_id?: string | null
          tech_opinion?: string | null
          ticket_number?: string
          time_spent_minutes?: number
          title?: string
          tried_solutions?: string | null
          updated_at?: string
          urgency?: Database["public"]["Enums"]["ticket_urgency"]
          urgency_admin_change_reason?: string | null
          urgency_admin_changed_at?: string | null
          urgency_admin_changed_by?: string | null
          urgency_admin_reviewed?: boolean | null
          urgency_ai_confidence?: number | null
          urgency_ai_reason?: string | null
          urgency_color?: string | null
          urgency_label?: string | null
          urgency_selected_by?: string | null
          urgency_selected_source?: string | null
          urgency_user_confirmed_high_priority?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "technical_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_on_behalf_of_id_fkey"
            columns: ["on_behalf_of_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_opened_by_id_fkey"
            columns: ["opened_by_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "ticket_subcategories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets_close_audit: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          attempted_status: string
          created_at: string
          id: string
          justification: string | null
          metadata: Json
          previous_status: string | null
          reason: string | null
          result: string
          ticket_id: string
        }
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          attempted_status: string
          created_at?: string
          id?: string
          justification?: string | null
          metadata?: Json
          previous_status?: string | null
          reason?: string | null
          result: string
          ticket_id: string
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          attempted_status?: string
          created_at?: string
          id?: string
          justification?: string | null
          metadata?: Json
          previous_status?: string | null
          reason?: string | null
          result?: string
          ticket_id?: string
        }
        Relationships: []
      }
      user_alert_audit_log: {
        Row: {
          action: string
          alert_key: string
          created_at: string
          id: string
          metadata: Json
          user_id: string | null
        }
        Insert: {
          action: string
          alert_key: string
          created_at?: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Update: {
          action?: string
          alert_key?: string
          created_at?: string
          id?: string
          metadata?: Json
          user_id?: string | null
        }
        Relationships: []
      }
      user_alert_views: {
        Row: {
          alert_key: string
          created_at: string
          dismissed_at: string | null
          first_viewed_at: string | null
          id: string
          last_viewed_at: string | null
          updated_at: string
          user_id: string
          view_count: number
        }
        Insert: {
          alert_key: string
          created_at?: string
          dismissed_at?: string | null
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          updated_at?: string
          user_id: string
          view_count?: number
        }
        Update: {
          alert_key?: string
          created_at?: string
          dismissed_at?: string | null
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          updated_at?: string
          user_id?: string
          view_count?: number
        }
        Relationships: []
      }
      user_audit_logs: {
        Row: {
          action: string
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_feature_release_views: {
        Row: {
          feature_key: string
          seen_at: string
          user_id: string
        }
        Insert: {
          feature_key: string
          seen_at?: string
          user_id: string
        }
        Update: {
          feature_key?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_groups: {
        Row: {
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "technical_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_groups_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_menu_permissions: {
        Row: {
          allowed: boolean
          id: string
          menu_key: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          allowed?: boolean
          id?: string
          menu_key: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          allowed?: boolean
          id?: string
          menu_key?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_notification_preferences: {
        Row: {
          created_at: string | null
          email_enabled: boolean | null
          id: string
          in_app_enabled: boolean | null
          notification_type_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          email_enabled?: boolean | null
          id?: string
          in_app_enabled?: boolean | null
          notification_type_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          email_enabled?: boolean | null
          id?: string
          in_app_enabled?: boolean | null
          notification_type_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notification_preferences_notification_type_id_fkey"
            columns: ["notification_type_id"]
            isOneToOne: false
            referencedRelation: "notification_types"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notification_sound_prefs: {
        Row: {
          created_at: string
          event_key: string
          id: string
          play_sound: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_key: string
          id?: string
          play_sound?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_key?: string
          id?: string
          play_sound?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_tutorial_progress: {
        Row: {
          completed: boolean | null
          completed_at: string | null
          created_at: string
          current_step: number | null
          id: string
          skipped: boolean | null
          tutorial_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed?: boolean | null
          completed_at?: string | null
          created_at?: string
          current_step?: number | null
          id?: string
          skipped?: boolean | null
          tutorial_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean | null
          completed_at?: string | null
          created_at?: string
          current_step?: number | null
          id?: string
          skipped?: boolean | null
          tutorial_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      verification_codes: {
        Row: {
          code_hash: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          last_sent_at: string | null
          type: string
          user_id: string | null
        }
        Insert: {
          code_hash: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          last_sent_at?: string | null
          type: string
          user_id?: string | null
        }
        Update: {
          code_hash?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      welcome_message_settings: {
        Row: {
          description: string | null
          duration_ms: number | null
          icon_name: string | null
          id: string
          is_enabled: boolean | null
          title: string | null
          updated_at: string | null
        }
        Insert: {
          description?: string | null
          duration_ms?: number | null
          icon_name?: string | null
          id?: string
          is_enabled?: boolean | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          description?: string | null
          duration_ms?: number | null
          icon_name?: string | null
          id?: string
          is_enabled?: boolean | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      email_queue_all: {
        Row: {
          attempts: number | null
          created_at: string | null
          from_email: string | null
          id: string | null
          last_error: string | null
          max_attempts: number | null
          next_retry_at: string | null
          payload: Json | null
          provider: string | null
          recipient_email: string | null
          recipient_name: string | null
          related_ticket_id: string | null
          related_user_id: string | null
          sent_at: string | null
          status: string | null
          subject: string | null
          template_name: string | null
          updated_at: string | null
        }
        Insert: {
          attempts?: number | null
          created_at?: string | null
          from_email?: string | null
          id?: string | null
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          payload?: Json | null
          provider?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status?: string | null
          subject?: string | null
          template_name?: string | null
          updated_at?: string | null
        }
        Update: {
          attempts?: number | null
          created_at?: string | null
          from_email?: string | null
          id?: string | null
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          payload?: Json | null
          provider?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          related_ticket_id?: string | null
          related_user_id?: string | null
          sent_at?: string | null
          status?: string | null
          subject?: string | null
          template_name?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      participants_directory: {
        Row: {
          created_at: string | null
          department: string | null
          email: string | null
          full_name: string | null
          id: string | null
          internal_role: string | null
          is_active_microsoft: boolean | null
          is_active_system: boolean | null
          job_title: string | null
          location: string | null
          origin: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          department?: string | null
          email?: string | null
          full_name?: string | null
          id?: string | null
          internal_role?: string | null
          is_active_microsoft?: boolean | null
          is_active_system?: boolean | null
          job_title?: string | null
          location?: string | null
          origin?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          department?: string | null
          email?: string | null
          full_name?: string | null
          id?: string | null
          internal_role?: string | null
          is_active_microsoft?: boolean | null
          is_active_system?: boolean | null
          job_title?: string | null
          location?: string | null
          origin?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      apply_retention_policy: { Args: { _policy_id: string }; Returns: Json }
      can_close_ticket: {
        Args: { _ticket_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_ticket: { Args: { _ticket_id: string }; Returns: boolean }
      check_recovery_quota: { Args: { user_email: string }; Returns: Json }
      clear_own_force_password_change: { Args: never; Returns: undefined }
      create_admin_notification: {
        Args: {
          p_body: string
          p_event_key: string
          p_link?: string
          p_metadata?: Json
          p_priority?: string
          p_report_id?: string
          p_ticket_id?: string
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      create_ticket_with_notification: {
        Args: {
          p_category_id: string
          p_client_request_id?: string
          p_description: string
          p_impact: string
          p_location?: string
          p_requester_full_name?: string
          p_requester_job_title?: string
          p_requester_phone?: string
          p_subcategory_id: string
          p_title: string
          p_tried_solutions?: string
          p_urgency: string
          p_user_id: string
        }
        Returns: Json
      }
      current_user_has_any_role: {
        Args: { _roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
      }
      db_maint_analyze_table: { Args: { p_table: string }; Returns: Json }
      db_maint_check_grants: { Args: { p_tables: string[] }; Returns: Json }
      db_maint_count_critical: { Args: never; Returns: Json }
      db_maint_diagnose: { Args: never; Returns: Json }
      db_maint_recommend_indexes: { Args: never; Returns: Json }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      dismiss_user_alert: { Args: { p_alert_key: string }; Returns: Json }
      email_queue_dispatch: { Args: never; Returns: undefined }
      enqueue_email:
        | { Args: { message: Json; queue_name?: string }; Returns: Json }
        | { Args: { payload: Json; queue_name: string }; Returns: number }
      enqueue_onedrive_retry: {
        Args: {
          p_attachment_id: string
          p_bucket_name: string
          p_comment_id: string
          p_created_by: string
          p_feature_key: string
          p_file_name: string
          p_file_size: number
          p_folder_template: string
          p_last_error: string
          p_last_error_code: string
          p_mime_type: string
          p_storage_path: string
          p_target_path: string
          p_ticket_id: string
        }
        Returns: string
      }
      enqueue_ticket_notification_email: {
        Args: {
          p_actor_id: string
          p_context: string
          p_event_id?: string
          p_html: string
          p_include_actor?: boolean
          p_metadata?: Json
          p_subject: string
          p_text?: string
          p_ticket_id: string
        }
        Returns: number
      }
      ensure_email_unsubscribe_token: {
        Args: { p_email: string }
        Returns: string
      }
      escape_html: { Args: { p_value: string }; Returns: string }
      export_participants_to_users: {
        Args: { default_password_hash: string }
        Returns: Json
      }
      get_evaluation_sync_failures: {
        Args: { _limit?: number }
        Returns: {
          created_at: string
          error: string
          id: string
          ticket_id: string
          user_id: string
        }[]
      }
      get_mandatory_admin_recipients: {
        Args: never
        Returns: {
          email: string
          user_id: string
        }[]
      }
      get_public_tables: {
        Args: never
        Returns: {
          tablename: string
        }[]
      }
      get_system_health_stats: { Args: never; Returns: Json }
      get_table_columns: {
        Args: { p_table_name: string }
        Returns: {
          column_default: string
          column_name: string
          data_type: string
          is_nullable: string
        }[]
      }
      get_ticket_notification_recipients: {
        Args: {
          p_actor_id?: string
          p_include_actor?: boolean
          p_ticket_id: string
        }
        Returns: {
          email: string
          full_name: string
          reason: string
          recipient_role: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      html_to_plain_text: {
        Args: { p_fallback?: string; p_html: string }
        Returns: string
      }
      increment_article_views: {
        Args: { article_id: string }
        Returns: undefined
      }
      increment_recovery_quota: {
        Args: { user_email: string }
        Returns: undefined
      }
      increment_user_alert_view: {
        Args: { p_alert_key: string; p_max_views?: number }
        Returns: Json
      }
      is_admin:
        | { Args: never; Returns: boolean }
        | { Args: { _user_id: string }; Returns: boolean }
      is_admin_user: { Args: never; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      list_active_login_alerts: {
        Args: never
        Returns: {
          alert_key: string
          description: string
          display_seconds: number
          link: string
          max_views: number
          title: string
          view_count: number
        }[]
      }
      log_email_provider_audit: {
        Args: {
          p_action_type: string
          p_context: string
          p_error_message?: string
          p_function_name: string
          p_metadata?: Json
          p_provider_effective: string
          p_status?: string
        }
        Returns: string
      }
      log_profile_error: {
        Args: { p_error: string; p_payload: Json; p_user_id: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      normalize_category_name: { Args: { p_name: string }; Returns: string }
      pending_evaluations_count: {
        Args: { p_user_id: string }
        Returns: number
      }
      rate_limit_hit: {
        Args: { _bucket: string; _key: string; _window_seconds: number }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_ticket_evaluations: { Args: never; Returns: Json }
      render_notification_template: {
        Args: { p_event_key: string; p_vars: Json }
        Returns: Json
      }
      repair_admin_notifications: { Args: never; Returns: Json }
      reprocess_email_failures_for_function: {
        Args: { p_context: string }
        Returns: Json
      }
      resolve_email_provider: { Args: { p_context: string }; Returns: string }
      run_all_auto_retention_policies: { Args: never; Returns: Json }
      send_welcome_email: { Args: { p_user_id: string }; Returns: undefined }
      should_play_notification_sound: {
        Args: { p_event_key: string; p_user_id: string }
        Returns: boolean
      }
      unsubscribe_email_by_token: { Args: { p_token: string }; Returns: Json }
      update_own_requester_profile: {
        Args: {
          p_full_name: string
          p_job_title: string
          p_location_unit: string
          p_patrimony: string
          p_phone: string
        }
        Returns: {
          avatar_url: string | null
          can_edit_credentials: boolean | null
          created_at: string
          department_id: string | null
          email: string
          email_confirmed: boolean | null
          email_confirmed_at: string | null
          force_password_change: boolean | null
          full_name: string
          id: string
          is_active: boolean
          is_technical: boolean | null
          job_title: string | null
          last_login_at: string | null
          last_notification_seen_at: string | null
          last_notification_sound_at: string | null
          last_recovery_request_at: string | null
          last_ticket_titles: string[]
          last_welcome_viewed_at: string | null
          location_unit: string | null
          microsoft_user_id: string | null
          notification_sound_enabled: boolean
          patrimony: string | null
          phone: string | null
          provider: string | null
          recovery_month_index: number | null
          recovery_requests_this_month: number | null
          role: string | null
          show_help_tooltips: boolean | null
          status: string | null
          tenant_id: string | null
          updated_at: string
          user_notification_prefs: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      user_coordinates_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      user_in_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "solicitante" | "tecnico" | "coordenador" | "administrador"
      asset_status: "em_uso" | "em_estoque" | "manutencao" | "descartado"
      issue_report_priority: "baixa" | "media" | "alta" | "critica"
      issue_report_status:
        | "novo"
        | "em_analise"
        | "aguardando_informacao"
        | "corrigido"
        | "rejeitado"
        | "arquivado"
      ticket_impact: "baixo" | "medio" | "alto"
      ticket_priority: "baixa" | "media" | "alta" | "critica"
      ticket_priority_type: "baixa" | "media" | "alta" | "critica"
      ticket_status:
        | "novo"
        | "triagem"
        | "atribuido"
        | "em_atendimento"
        | "aguardando_solicitante"
        | "aguardando_fornecedor"
        | "resolvido"
        | "fechado"
        | "cancelado"
      ticket_status_type:
        | "novo"
        | "em_triagem"
        | "em_andamento"
        | "aguardando_usuario"
        | "aguardando_terceiro"
        | "resolvido"
        | "encerrado"
        | "reaberto"
        | "cancelado"
      ticket_urgency: "baixa" | "media" | "alta" | "critica"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["solicitante", "tecnico", "coordenador", "administrador"],
      asset_status: ["em_uso", "em_estoque", "manutencao", "descartado"],
      issue_report_priority: ["baixa", "media", "alta", "critica"],
      issue_report_status: [
        "novo",
        "em_analise",
        "aguardando_informacao",
        "corrigido",
        "rejeitado",
        "arquivado",
      ],
      ticket_impact: ["baixo", "medio", "alto"],
      ticket_priority: ["baixa", "media", "alta", "critica"],
      ticket_priority_type: ["baixa", "media", "alta", "critica"],
      ticket_status: [
        "novo",
        "triagem",
        "atribuido",
        "em_atendimento",
        "aguardando_solicitante",
        "aguardando_fornecedor",
        "resolvido",
        "fechado",
        "cancelado",
      ],
      ticket_status_type: [
        "novo",
        "em_triagem",
        "em_andamento",
        "aguardando_usuario",
        "aguardando_terceiro",
        "resolvido",
        "encerrado",
        "reaberto",
        "cancelado",
      ],
      ticket_urgency: ["baixa", "media", "alta", "critica"],
    },
  },
} as const
