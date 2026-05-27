I will implement the requested features for ticket management:

1.  **Notification on Resolution**: Ensure the user receives a clear notification when their ticket is marked as "Resolvido".
2.  **Reopen Ticket**: Add a "Reabrir Chamado" button in the ticket details page for tickets that are "Resolvido" or "Fechado". This will set the status back to "em_atendimento" (or "novo" if unassigned) and notify the technician.
3.  **Evaluate Ticket**: Add an "Avaliar Atendimento" button in the ticket details page for tickets that are "Resolvido" or "Fechado". This will open a dialog with the evaluation form.
4.  **Enforced Evaluation Logic**:
    *   Reopening a ticket is allowed without evaluation.
    *   Creating a *new* ticket requires evaluating any pending "Resolvido" or "Fechado" tickets (this is already partially implemented, I will ensure it's robust).

### Technical Details:
*   **src/routes/tickets/$ticketId.tsx**:
    *   Add `reopenTicketMutation` to update ticket status.
    *   Add UI buttons for "Reabrir Chamado" and "Avaliar Atendimento".
    *   Wrap `TicketEvaluationForm` in a Dialog for easier access from the details page.
*   **src/routes/tickets/new.tsx**:
    *   Ensure the "Pending Evaluation" block properly prevents form submission or display until evaluated.
