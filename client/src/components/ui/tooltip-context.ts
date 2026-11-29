import { createContext } from 'react';

/** True below a `TooltipProvider`, so a lone tooltip knows to supply its own. */
export const TooltipProviderContext = createContext(false);
