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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      production_batches: {
        Row: {
          balance: number
          code: string
          color: string
          created_at: string
          dispatched_kg: number
          dispatched_rolls: number
          fabric: string
          final: number
          id: string
          input: number
          movement_date: string
          nf: string
          nf_weight: number
          parent_id: string | null
          partner: string
          raw: number
          rib_dispatched_kg: number
          rib_dispatched_rolls: number
          rib_kg: number
          rib_rolls: number
          rolls: number
          stage: string
          status: string
          workspace_id: string
          yarn_mix: Json
        }
        Insert: {
          balance?: number
          code: string
          color?: string
          created_at?: string
          dispatched_kg?: number
          dispatched_rolls?: number
          fabric: string
          final?: number
          id?: string
          input: number
          movement_date?: string
          nf: string
          nf_weight?: number
          parent_id?: string | null
          partner: string
          raw?: number
          rib_dispatched_kg?: number
          rib_dispatched_rolls?: number
          rib_kg?: number
          rib_rolls?: number
          rolls?: number
          stage: string
          status: string
          workspace_id: string
          yarn_mix?: Json
        }
        Update: {
          balance?: number
          code?: string
          color?: string
          created_at?: string
          dispatched_kg?: number
          dispatched_rolls?: number
          fabric?: string
          final?: number
          id?: string
          input?: number
          movement_date?: string
          nf?: string
          nf_weight?: number
          parent_id?: string | null
          partner?: string
          raw?: number
          rib_dispatched_kg?: number
          rib_dispatched_rolls?: number
          rib_kg?: number
          rib_rolls?: number
          rolls?: number
          stage?: string
          status?: string
          workspace_id?: string
          yarn_mix?: Json
        }
        Relationships: [
          {
            foreignKeyName: "production_batches_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "production_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_batches_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "production_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      production_movements: {
        Row: {
          action: string
          actor: string
          after_data: Json
          batch_id: string
          before_data: Json | null
          created_at: string
          id: string
          nf: string
          workspace_id: string
        }
        Insert: {
          action: string
          actor: string
          after_data: Json
          batch_id: string
          before_data?: Json | null
          created_at?: string
          id?: string
          nf: string
          workspace_id: string
        }
        Update: {
          action?: string
          actor?: string
          after_data?: Json
          batch_id?: string
          before_data?: Json | null
          created_at?: string
          id?: string
          nf?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "production_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_movements_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "production_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      production_workspaces: {
        Row: {
          id: string
          logo: string | null
          logo_align: string
          logo_scale: number
          loss_limit: number
          name: string
        }
        Insert: {
          id?: string
          logo?: string | null
          logo_align?: string
          logo_scale?: number
          loss_limit?: number
          name?: string
        }
        Update: {
          id?: string
          logo?: string | null
          logo_align?: string
          logo_scale?: number
          loss_limit?: number
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string
          display_name: string
          id: string
        }
        Insert: {
          avatar_url?: string
          display_name?: string
          id: string
        }
        Update: {
          avatar_url?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          email: string
          role: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          email?: string
          role: string
          user_id: string
          workspace_id: string
        }
        Update: {
          email?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "production_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invites: {
        Row: {
          created_at: string
          email: string
          id: string
          role: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          role: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          role?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "production_workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_company: {
        Args: { p_admin_email: string; p_name: string }
        Returns: string
      }
      dispatch_rolls_to_cut: {
        Args: {
          p_batch_id: string
          p_cut: string
          p_date: string
          p_rolls: number
        }
        Returns: number
      }
      dispatch_rolls_with_rib: {
        Args: {
          p_batch_id: string
          p_cut: string
          p_date: string
          p_rib_rolls: number
          p_rolls: number
        }
        Returns: number
      }
      edit_production_batch: {
        Args: { p_batch_id: string; p_data: Json }
        Returns: undefined
      }
      initialize_production_workspace: { Args: never; Returns: string }
      invite_workspace_member: {
        Args: { p_email: string; p_role: string; p_workspace: string }
        Returns: undefined
      }
      is_platform_admin: { Args: never; Returns: boolean }
      is_workspace_admin: { Args: { w: string }; Returns: boolean }
      move_production_batch: {
        Args: { p_action: string; p_batch_id: string; p_data: Json }
        Returns: string
      }
      move_production_batch_rib: {
        Args: { p_action: string; p_batch_id: string; p_data: Json }
        Returns: string
      }
      platform_has_owner: { Args: never; Returns: boolean }
      receive_yarn_entries: {
        Args: { p_date: string; p_items: Json; p_nf: string; p_partner: string }
        Returns: undefined
      }
      receive_yarn_into_weaving: {
        Args: {
          p_date: string
          p_fabric: string
          p_items: Json
          p_nf: string
          p_partner: string
          p_supplier: string
        }
        Returns: string
      }
      remove_workspace_member: {
        Args: { p_email: string; p_workspace: string }
        Returns: undefined
      }
      reverse_cut_dispatch: { Args: { p_movement_id: string }; Returns: number }
      send_yarn_mix_to_weaving: {
        Args: {
          p_date: string
          p_fabric: string
          p_items: Json
          p_partner: string
        }
        Returns: string
      }
      set_company_logo:
        | { Args: { p_logo: string; p_workspace: string }; Returns: undefined }
        | {
            Args: {
              p_align?: string
              p_logo: string
              p_scale?: number
              p_workspace: string
            }
            Returns: undefined
          }
      set_company_loss_limit: {
        Args: { p_limit: number; p_workspace: string }
        Returns: undefined
      }
      undo_production_batch: {
        Args: { p_batch_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
