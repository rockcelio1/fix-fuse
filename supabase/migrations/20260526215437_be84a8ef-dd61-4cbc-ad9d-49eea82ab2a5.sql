-- Add 'critica' to ticket_urgency enum
ALTER TYPE public.ticket_urgency ADD VALUE IF NOT EXISTS 'critica';
