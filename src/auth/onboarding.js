const ONBOARDING_ROUTES = {
  CREATE_FIRST_PROGRAM: {
    path: "/programs",
    label: "Create First Program",
    description: "Set up your first program to start assigning memberships.",
  },
  ADD_FIRST_CLIENT: {
    path: "/clients",
    label: "Add First Client",
    description: "Add your first client to start attendance and payment tracking.",
  },
  CONNECT_WHATSAPP: {
    path: "/gym-profile",
    label: "Connect WhatsApp",
    description: "Finish the WhatsApp sender setup for this gym.",
  },
  COMPLETE: {
    path: "/dashboard",
    label: "Open Dashboard",
    description: "Your onboarding is complete.",
  },
};

export function resolveOnboardingPath(onboarding, fallback = "/dashboard") {
  const nextStep = String(onboarding?.nextStep || "").trim().toUpperCase();
  if (ONBOARDING_ROUTES[nextStep]?.path) {
    return ONBOARDING_ROUTES[nextStep].path;
  }
  if (onboarding?.completed === false) {
    if (onboarding?.hasPrograms === false) {
      return ONBOARDING_ROUTES.CREATE_FIRST_PROGRAM.path;
    }
    if (onboarding?.hasClients === false) {
      return ONBOARDING_ROUTES.ADD_FIRST_CLIENT.path;
    }
  }
  return fallback;
}

export function getOnboardingAction(onboarding) {
  const nextStep = String(onboarding?.nextStep || "").trim().toUpperCase();
  if (ONBOARDING_ROUTES[nextStep]) {
    return ONBOARDING_ROUTES[nextStep];
  }
  if (onboarding?.completed === false) {
    if (onboarding?.hasPrograms === false) {
      return ONBOARDING_ROUTES.CREATE_FIRST_PROGRAM;
    }
    if (onboarding?.hasClients === false) {
      return ONBOARDING_ROUTES.ADD_FIRST_CLIENT;
    }
  }
  return null;
}
