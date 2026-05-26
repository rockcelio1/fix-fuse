1. **Theme & Visual Identity**:
    - Update `src/styles.css` to refine the color palette. Use a lighter, more modern "futuristic" base with glassmorphism effects.
    - Leverage the FACOM orange/yellow colors for accents and primary buttons, but in a refined way.
    - Add global animations (floating elements, shimmer effects).

2. **3D AI Integration**:
    - Create a 3D-effect button for the AI assistant.
    - Redesign `TicketAIConsultant.tsx` to be the "gatekeeper" for ticket creation.
    - Implement a flow where the AI analyzes the problem and decides if a ticket is necessary.

3. **New Ticket Workflow**:
    - Update `src/routes/tickets/new.tsx` to hide the form until the AI "approves" the request.
    - Automatically populate the ticket title and description from the AI chat summary.
    - Ensure all mandatory fields (name, role, phone) are integrated and validated.

4. **Animations & 3D Elements**:
    - Use Framer Motion for smooth transitions between the AI chat and the ticket form.
    - Add "3D-like" depth to cards and interactive elements using box-shadows and subtle transforms.
    - Enhance dashboard charts with animated entries.
