export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12.2.3 (519615d)';
  };
  public: {
    Tables: {
      app_admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          booking_id: number | null;
          checked_in_at: string | null;
          class_id: number;
          client_id: number;
          client_package_id: number | null;
          created_at: string;
          id: number;
        };
        Insert: {
          booking_id?: number | null;
          checked_in_at?: string | null;
          class_id: number;
          client_id: number;
          client_package_id?: number | null;
          created_at?: string;
          id?: number;
        };
        Update: {
          booking_id?: number | null;
          checked_in_at?: string | null;
          class_id?: number;
          client_id?: number;
          client_package_id?: number | null;
          created_at?: string;
          id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'attendance_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: true;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'classes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_client_package_id_fkey';
            columns: ['client_package_id'];
            isOneToOne: false;
            referencedRelation: 'client_packages';
            referencedColumns: ['id'];
          },
        ];
      };
      bookings: {
        Row: {
          availability_slot_id: number | null;
          booked_at: string;
          cancellation_cutoff_at: string;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          class_id: number | null;
          client_id: number;
          client_package_id: number | null;
          coach_name: string | null;
          created_at: string;
          credit_refunded_at: string | null;
          ends_at: string;
          id: number;
          service_type: string;
          session_title: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          availability_slot_id?: number | null;
          booked_at?: string;
          cancellation_cutoff_at: string;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          class_id?: number | null;
          client_id: number;
          client_package_id?: number | null;
          coach_name?: string | null;
          created_at?: string;
          credit_refunded_at?: string | null;
          ends_at: string;
          id?: number;
          service_type: string;
          session_title: string;
          starts_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          availability_slot_id?: number | null;
          booked_at?: string;
          cancellation_cutoff_at?: string;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          class_id?: number | null;
          client_id?: number;
          client_package_id?: number | null;
          coach_name?: string | null;
          created_at?: string;
          credit_refunded_at?: string | null;
          ends_at?: string;
          id?: number;
          service_type?: string;
          session_title?: string;
          starts_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_availability_slot_id_fkey';
            columns: ['availability_slot_id'];
            isOneToOne: false;
            referencedRelation: 'coach_availability';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_class_id_fkey';
            columns: ['class_id'];
            isOneToOne: false;
            referencedRelation: 'classes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_client_package_id_fkey';
            columns: ['client_package_id'];
            isOneToOne: false;
            referencedRelation: 'client_packages';
            referencedColumns: ['id'];
          },
        ];
      };
      class_templates: {
        Row: {
          class_type: string;
          coach_user_id: string | null;
          day_of_week: number;
          duration_minutes: number;
          id: number;
          is_client_bookable: boolean;
          start_time: string;
          title: string;
        };
        Insert: {
          class_type: string;
          coach_user_id?: string | null;
          day_of_week: number;
          duration_minutes?: number;
          id?: number;
          is_client_bookable?: boolean;
          start_time: string;
          title: string;
        };
        Update: {
          class_type?: string;
          coach_user_id?: string | null;
          day_of_week?: number;
          duration_minutes?: number;
          id?: number;
          is_client_bookable?: boolean;
          start_time?: string;
          title?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          class_type: string;
          coach_user_id: string | null;
          duration_minutes: number;
          id: number;
          is_client_bookable: boolean;
          scheduled_date: string;
          start_time: string;
          template_id: number | null;
          title: string;
        };
        Insert: {
          class_type: string;
          coach_user_id?: string | null;
          duration_minutes?: number;
          id?: number;
          is_client_bookable?: boolean;
          scheduled_date: string;
          start_time: string;
          template_id?: number | null;
          title: string;
        };
        Update: {
          class_type?: string;
          coach_user_id?: string | null;
          duration_minutes?: number;
          id?: number;
          is_client_bookable?: boolean;
          scheduled_date?: string;
          start_time?: string;
          template_id?: number | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'classes_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'class_templates';
            referencedColumns: ['id'];
          },
        ];
      };
      client_packages: {
        Row: {
          classes_remaining: number | null;
          client_id: number;
          expiration_date: string | null;
          id: number;
          package_id: number;
          payment_status: string;
          start_date: string | null;
        };
        Insert: {
          classes_remaining?: number | null;
          client_id: number;
          expiration_date?: string | null;
          id?: number;
          package_id: number;
          payment_status?: string;
          start_date?: string | null;
        };
        Update: {
          classes_remaining?: number | null;
          client_id?: number;
          expiration_date?: string | null;
          id?: number;
          package_id?: number;
          payment_status?: string;
          start_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'client_packages_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'client_packages_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
        ];
      };
      clients: {
        Row: {
          created_at: string;
          email: string | null;
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          first_name: string;
          id: number;
          instagram_handle: string | null;
          last_name: string;
          phone: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          first_name: string;
          id?: number;
          instagram_handle?: string | null;
          last_name: string;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          first_name?: string;
          id?: number;
          instagram_handle?: string | null;
          last_name?: string;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      coach_availability: {
        Row: {
          coach_user_id: string;
          created_at: string;
          ends_at: string;
          id: number;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          coach_user_id: string;
          created_at?: string;
          ends_at: string;
          id?: number;
          starts_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          coach_user_id?: string;
          created_at?: string;
          ends_at?: string;
          id?: number;
          starts_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'coach_availability_coach_user_id_fkey';
            columns: ['coach_user_id'];
            isOneToOne: false;
            referencedRelation: 'coach_profiles';
            referencedColumns: ['user_id'];
          },
        ];
      };
      coach_profiles: {
        Row: {
          bio: string | null;
          created_at: string;
          display_name: string;
          is_active: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          is_active?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          bio?: string | null;
          created_at?: string;
          display_name?: string;
          is_active?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'coach_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'app_admins';
            referencedColumns: ['user_id'];
          },
        ];
      };
      gym_settings: {
        Row: {
          cancellation_window_hours: number;
          id: boolean;
          timezone: string;
          updated_at: string;
        };
        Insert: {
          cancellation_window_hours?: number;
          id?: boolean;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          cancellation_window_hours?: number;
          id?: boolean;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      packages: {
        Row: {
          expires_in_weeks: number | null;
          id: number;
          is_unlimited: boolean;
          name: string;
          package_kind: string;
          price: number | null;
          service_type: string;
          total_classes: number | null;
        };
        Insert: {
          expires_in_weeks?: number | null;
          id?: number;
          is_unlimited?: boolean;
          name: string;
          package_kind?: string;
          price?: number | null;
          service_type: string;
          total_classes?: number | null;
        };
        Update: {
          expires_in_weeks?: number | null;
          id?: number;
          is_unlimited?: boolean;
          name?: string;
          package_kind?: string;
          price?: number | null;
          service_type?: string;
          total_classes?: number | null;
        };
        Relationships: [];
      };
      pt_booking_requests: {
        Row: {
          admin_user_id: string;
          availability_slot_id: number;
          booking_id: number | null;
          client_id: number;
          client_package_id: number;
          coach_name: string;
          created_at: string;
          credit_refunded_at: string | null;
          credit_released_at: string | null;
          credit_reserved_at: string;
          ends_at: string;
          expired_at: string | null;
          id: number;
          is_unlimited: boolean;
          requested_at: string;
          responded_at: string | null;
          responded_by: string | null;
          session_title: string;
          starts_at: string;
          status: string;
          updated_at: string;
          withdrawn_at: string | null;
        };
        Insert: {
          admin_user_id?: string;
          availability_slot_id: number;
          booking_id?: number | null;
          client_id: number;
          client_package_id: number;
          coach_name: string;
          created_at?: string;
          credit_refunded_at?: string | null;
          credit_released_at?: string | null;
          credit_reserved_at?: string;
          ends_at: string;
          expired_at?: string | null;
          id?: number;
          is_unlimited?: boolean;
          requested_at?: string;
          responded_at?: string | null;
          responded_by?: string | null;
          session_title?: string;
          starts_at: string;
          status?: string;
          updated_at?: string;
          withdrawn_at?: string | null;
        };
        Update: {
          admin_user_id?: string;
          availability_slot_id?: number;
          booking_id?: number | null;
          client_id?: number;
          client_package_id?: number;
          coach_name?: string;
          created_at?: string;
          credit_refunded_at?: string | null;
          credit_released_at?: string | null;
          credit_reserved_at?: string;
          ends_at?: string;
          expired_at?: string | null;
          id?: number;
          is_unlimited?: boolean;
          requested_at?: string;
          responded_at?: string | null;
          responded_by?: string | null;
          session_title?: string;
          starts_at?: string;
          status?: string;
          updated_at?: string;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pt_booking_requests_admin_user_id_fkey';
            columns: ['admin_user_id'];
            isOneToOne: false;
            referencedRelation: 'app_admins';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'pt_booking_requests_availability_slot_id_fkey';
            columns: ['availability_slot_id'];
            isOneToOne: false;
            referencedRelation: 'coach_availability';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pt_booking_requests_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: true;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pt_booking_requests_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pt_booking_requests_client_package_id_fkey';
            columns: ['client_package_id'];
            isOneToOne: false;
            referencedRelation: 'client_packages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'pt_booking_requests_responded_by_fkey';
            columns: ['responded_by'];
            isOneToOne: false;
            referencedRelation: 'app_admins';
            referencedColumns: ['user_id'];
          },
        ];
      };
      push_tokens: {
        Row: {
          created_at: string;
          expo_push_token: string;
          id: number;
          platform: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          expo_push_token: string;
          id?: number;
          platform: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expo_push_token?: string;
          id?: number;
          platform?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      add_group_roster_check_in: {
        Args: {
          p_class_id: number;
          p_client_id: number;
        };
        Returns: {
          attendance_id: number;
          checked_in: boolean;
          client_id: number;
          client_package_id: number | null;
          remaining_after: number | null;
          status: string;
        }[];
      };
      book_my_group_class: {
        Args: {
          p_class_id: number;
        };
        Returns: {
          booking_id: number;
          cancellation_cutoff_at: string;
          is_unlimited: boolean;
          remaining_after: number | null;
        }[];
      };
      book_my_pt_slot: {
        Args: {
          p_availability_slot_id: number;
        };
        Returns: {
          booking_id: number;
          cancellation_cutoff_at: string;
          is_unlimited: boolean;
          remaining_after: number | null;
        }[];
      };
      cancel_my_booking: {
        Args: {
          p_booking_id: number;
        };
        Returns: {
          booking_id: number;
          cancellation_status: string;
          credit_refunded: boolean;
        }[];
      };
      cancel_session: {
        Args: {
          p_class_id: number;
        };
        Returns: boolean;
      };
      claim_client_profile: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      create_client_and_group_check_in: {
        Args: {
          p_class_id: number;
          p_full_name: string;
        };
        Returns: {
          attendance_id: number;
          checked_in: boolean;
          client_id: number;
          client_package_id: number | null;
          remaining_after: number | null;
          status: string;
        }[];
      };
      finalize_expired_pt_requests: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      finalize_my_past_bookings: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      generate_classes_from_templates: {
        Args: {
          p_end_date: string;
          p_start_date: string;
        };
        Returns: number;
      };
      get_bookable_schedule: {
        Args: {
          p_end_at: string;
          p_start_at: string;
        };
        Returns: {
          coach_name: string;
          ends_at: string;
          is_booked: boolean;
          request_id: number | null;
          request_status: string | null;
          service_type: string;
          session_id: number;
          session_kind: string;
          starts_at: string;
          title: string;
        }[];
      };
      process_check_in: {
        Args: {
          p_class_id: number;
          p_client_id: number;
        };
        Returns: boolean;
      };
      register_my_push_token: {
        Args: {
          p_expo_push_token: string;
          p_platform: string;
        };
        Returns: number;
      };
      request_my_pt_slot: {
        Args: {
          p_availability_slot_id: number;
        };
        Returns: {
          is_unlimited: boolean;
          remaining_after: number | null;
          request_id: number;
          request_status: string;
        }[];
      };
      respond_to_pt_request: {
        Args: {
          p_decision: string;
          p_request_id: number;
        };
        Returns: {
          booking_id: number | null;
          credit_refunded: boolean;
          request_id: number;
          request_status: string;
        }[];
      };
      undo_check_in: {
        Args: {
          p_class_id: number;
          p_client_id: number;
        };
        Returns: boolean;
      };
      unregister_my_push_token: {
        Args: {
          p_expo_push_token: string;
        };
        Returns: boolean;
      };
      withdraw_my_pt_request: {
        Args: {
          p_request_id: number;
        };
        Returns: {
          credit_refunded: boolean;
          request_id: number;
          request_status: string;
        }[];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
