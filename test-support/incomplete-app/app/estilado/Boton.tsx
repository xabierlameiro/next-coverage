'use client';

import styled from 'styled-components';

// A client component styled at runtime, and no registry anywhere in the project: its rules are
// discarded on the server, so the page arrives unstyled until it hydrates.
export const Boton = styled.button`
  padding: 0.5rem 1rem;
`;
