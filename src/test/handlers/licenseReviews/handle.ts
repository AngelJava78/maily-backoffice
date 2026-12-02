import { HttpResponse, type PathParams } from 'msw';

import type { FailureControls } from '../shared/failures';
import type { RequestLog } from '../shared/requestLog';
import type { Authorization } from './authorize';
import { ClinicsError, validationError } from './model';

/** What an operation receives once the request has been recorded, identified and authorized. */
export interface RequestContext {
  readonly request: Request;
  readonly params: PathParams;
  /** The `sub` of the person asking. */
  readonly sub: string;
  /** The JSON body, or `null` when there is none. */
  readonly body: unknown;
}

type Operation = (context: RequestContext) => Response | Promise<Response>;

/** The JSON error of the platform: `{ code, message, errors? }`. */
export function toErrorResponse(error: ClinicsError): Response {
  return HttpResponse.json(
    {
      code: error.code,
      message: error.message,
      ...(error.fieldErrors === undefined ? {} : { errors: error.fieldErrors }),
    },
    { status: error.status },
  );
}

/**
 * The wrapper every operation goes through: a body that is not JSON, who is asking, the failures a
 * test injected, one of the permissions of the route, and only then the operation, which validates,
 * looks the person up and applies its rules. A refusal becomes its JSON answer.
 */
export function createHandle({
  log,
  failures,
  authorization,
}: {
  readonly log: RequestLog;
  readonly failures: FailureControls;
  readonly authorization: Authorization;
}) {
  return function handle(permissions: readonly string[], operation: Operation) {
    return async ({
      request,
      params,
    }: {
      readonly request: Request;
      readonly params: PathParams;
    }): Promise<Response> => {
      const recorded = await log.record(request);
      try {
        if (recorded.unreadableBody !== undefined) {
          throw validationError([
            { field: 'body', message: 'El cuerpo de la solicitud no es válido.' },
          ]);
        }
        const sub = authorization.authenticate(request);
        const injected = await failures.intercept(request, recorded.path);
        if (injected !== null) {
          return injected;
        }
        authorization.requireAnyOf(sub, permissions);
        return await operation({ request, params, sub, body: recorded.body });
      } catch (error) {
        if (error instanceof ClinicsError) {
          return toErrorResponse(error);
        }
        throw error;
      }
    };
  };
}

export type Handle = ReturnType<typeof createHandle>;
