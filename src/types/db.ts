
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "categories": {
                  Row: {
                    "icon": string | null,"id": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "icon"?: string | null,"id"?: number,"name": string
                  }
                  Update: {
                    "icon"?: string | null,"id"?: number,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"districts": {
                  Row: {
                    "id": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"name": string
                  }
                  Update: {
                    "id"?: number,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "consent_at": string,"consent_version": string,"created_at": string,"expo_push_token": string | null,"full_name": string,"id": string,"phone": string,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_at"?: string,"consent_version": string,"created_at"?: string,"expo_push_token"?: string | null,"full_name": string,"id": string,"phone": string,"role": Database["public"]['Enums']["user_role"]
                  }
                  Update: {
                    "consent_at"?: string,"consent_version"?: string,"created_at"?: string,"expo_push_token"?: string | null,"full_name"?: string,"id"?: string,"phone"?: string,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Relationships: [
                    
                  ]
                },"provider_districts": {
                  Row: {
                    "district_id": number,"provider_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "district_id": number,"provider_id": string
                  }
                  Update: {
                    "district_id"?: number,"provider_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "provider_districts_district_id_fkey"
      columns: ["district_id"]
isOneToOne: false
      referencedRelation: "districts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "provider_districts_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "provider_commissions"
      referencedColumns: ["provider_id"]
    },{
      foreignKeyName: "provider_districts_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["profile_id"]
    }
                  ]
                },"provider_services": {
                  Row: {
                    "category_id": number,"description": string | null,"price_from": number,"provider_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": number,"description"?: string | null,"price_from": number,"provider_id": string
                  }
                  Update: {
                    "category_id"?: number,"description"?: string | null,"price_from"?: number,"provider_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "provider_services_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "provider_services_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "provider_commissions"
      referencedColumns: ["provider_id"]
    },{
      foreignKeyName: "provider_services_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["profile_id"]
    }
                  ]
                },"providers": {
                  Row: {
                    "bio": string | null,"created_at": string,"display_name": string,"document_number": string | null,"photo_url": string | null,"profile_id": string,"status": Database["public"]['Enums']["provider_status"],"type": Database["public"]['Enums']["provider_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string | null,"created_at"?: string,"display_name": string,"document_number"?: string | null,"photo_url"?: string | null,"profile_id": string,"status"?: Database["public"]['Enums']["provider_status"],"type": Database["public"]['Enums']["provider_type"]
                  }
                  Update: {
                    "bio"?: string | null,"created_at"?: string,"display_name"?: string,"document_number"?: string | null,"photo_url"?: string | null,"profile_id"?: string,"status"?: Database["public"]['Enums']["provider_status"],"type"?: Database["public"]['Enums']["provider_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "providers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "comment": string | null,"created_at": string,"rating": number,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"rating": number,"request_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"rating"?: number,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "service_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"service_requests": {
                  Row: {
                    "address": string | null,"category_id": number,"client_id": string,"commission_rate": number | null,"completed_by": Database["public"]['Enums']["user_role"] | null,"created_at": string,"description": string,"district_id": number,"final_price": number | null,"id": string,"photo_urls": (string)[],"provider_id": string,"scheduled_at": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"category_id": number,"client_id": string,"commission_rate"?: number | null,"completed_by"?: Database["public"]['Enums']["user_role"] | null,"created_at"?: string,"description": string,"district_id": number,"final_price"?: number | null,"id"?: string,"photo_urls"?: (string)[],"provider_id": string,"scheduled_at": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"category_id"?: number,"client_id"?: string,"commission_rate"?: number | null,"completed_by"?: Database["public"]['Enums']["user_role"] | null,"created_at"?: string,"description"?: string,"district_id"?: number,"final_price"?: number | null,"id"?: string,"photo_urls"?: (string)[],"provider_id"?: string,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_requests_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_requests_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_requests_district_id_fkey"
      columns: ["district_id"]
isOneToOne: false
      referencedRelation: "districts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_requests_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "provider_commissions"
      referencedColumns: ["provider_id"]
    },{
      foreignKeyName: "service_requests_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["profile_id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "commission_rate": number,"id": boolean,"privacy_policy_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commission_rate"?: number,"id"?: boolean,"privacy_policy_version"?: string
                  }
                  Update: {
                    "commission_rate"?: number,"id"?: boolean,"privacy_policy_version"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "provider_commissions": {
                  Row: {
                    "display_name": string,"jobs": number | null,"jobs_missing_price": number | null,"month": string | null,"provider_id": string,"total_commission": number | null,"total_final_price": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "providers_profile_id_fkey"
      columns: ["provider_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"provider_ratings": {
                  Row: {
                    "avg_rating": number | null,"provider_id": string,"review_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "service_requests_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "provider_commissions"
      referencedColumns: ["provider_id"]
    },{
      foreignKeyName: "service_requests_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["profile_id"]
    }
                  ]
                }
          }
          Functions: {
            "anonymize_user":
{ Args: { "p_uid": string }; Returns: undefined
                           },
"create_request":
{ Args: { "p_address": string,"p_category_id": number,"p_description": string,"p_district_id": number,"p_photo_urls": (string)[],"p_provider_id": string,"p_scheduled_at": string }; Returns: string
                           },
"create_review":
{ Args: { "p_comment": string,"p_rating": number,"p_request_id": string }; Returns: undefined
                           },
"expire_pending_requests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_request_contact":
{ Args: { "p_request_id": string }; Returns: {
              "address": string,"client_name": string,"client_phone": string,"provider_phone": string
            }[]
                           },
"provider_reviews":
{ Args: { "p_provider_id": string }; Returns: {
              "comment": string,"created_at": string,"rating": number
            }[]
                           },
"search_providers":
{ Args: { "p_category_id": number,"p_district_id": number }; Returns: {
              "avg_rating": number,"display_name": string,"photo_url": string,"price_from": number,"provider_id": string,"review_count": number
            }[]
                           },
"set_final_price":
{ Args: { "p_price": number,"p_request_id": string }; Returns: undefined
                           },
"transition_request":
{ Args: { "p_final_price"?: number,"p_request_id": string,"p_to": Database["public"]['Enums']["request_status"] }; Returns: undefined
                           }
          }
          Enums: {
            "provider_status": "pendiente"|"aprobado"|"bloqueado","provider_type": "independiente"|"empresa","request_status": "pendiente"|"aceptada"|"rechazada"|"cancelada"|"expirada"|"completada","user_role": "cliente"|"proveedor"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "provider_status": ["pendiente", "aprobado", "bloqueado"],"provider_type": ["independiente", "empresa"],"request_status": ["pendiente", "aceptada", "rechazada", "cancelada", "expirada", "completada"],"user_role": ["cliente", "proveedor"]
          }
        }
} as const
