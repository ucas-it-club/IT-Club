export const clubPublicKey = ["club-public"] as const;
export const resourcesKey = ["resources"] as const;
export const responseFormsKey = ["response-forms"] as const;
export const formResponsesKey = (formId: string) => ["form-responses", formId] as const;
