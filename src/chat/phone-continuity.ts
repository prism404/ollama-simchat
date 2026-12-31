import type { PhoneExchange } from "./phone-types.ts";
import { advanceStoryTime } from "./autonomy.ts";

const normalize = (text: string) =>
  text.toLocaleLowerCase("fr").replace(/’/g, "'").trim();

// Only an explicit invitation and affirmative response create a plan. Never
// infer a date, duration, arrival, or an agreement from silence or a question.
export function acceptedPhoneMeeting(
  outgoing: string,
  incoming: string,
  time = "",
) {
  const proposal = outgoing
    .trim()
    .match(
      /^(?:on se retrouve|on se rejoint|tu me rejoins|tu veux me rejoindre)\s+([^?\n]{2,100})\s*\?$/iu,
    );
  if (
    !proposal ||
    !/^(?:au|aux|à|chez|devant|dans|sur)\s/iu.test(proposal[1]) ||
    /\b(?:pas|peut-être|annule|annuler|si|demain|hier|ce soir|ce matin|aujourd'hui)\b|\d{1,2}\s*(?:h|:)/u.test(
      normalize(proposal[1]),
    )
  )
    return null;
  const response = normalize(incoming);
  if (
    !/^(?:oui\b|d'accord\b|ok\b|avec plaisir\b|ça marche\b|bien sûr\b)/u.test(
      response,
    ) ||
    /\b(?:non|pas|mais|si|peut-être|impossible)\b/u.test(response)
  )
    return null;
  const delay = response.match(
    /\b(?:j'arrive|je te rejoins|j'y serai) dans (\d{1,3}) min(?:ute)?s?\b/u,
  );
  const minutes = delay ? Number(delay[1]) : 0;
  const due =
    minutes && minutes <= 180 ? advanceStoryTime(time, minutes) || null : null;
  return { location: proposal[1].trim(), description: outgoing.trim(), due };
}

export function guardPrematureArrival(
  reply: string,
  history: readonly PhoneExchange[],
  time: string,
  message: string,
) {
  const previous = history.at(-1);
  if (
    !previous ||
    !time ||
    !previous.narrativeTime ||
    !/\b(?:je t'attends|je te garde une place|je t'attendrai)\b/u.test(
      normalize(message),
    )
  )
    return reply;
  const due = acceptedPhoneMeeting(
    previous.outgoing,
    previous.incoming,
    previous.narrativeTime,
  )?.due;
  if (previous.narrativeTime !== time && (!due || time >= due)) return reply;
  const planned =
    acceptedPhoneMeeting(previous.outgoing, previous.incoming) ||
    /\b(?:j'y vais|je te rejoins|je pars|je suis en route|j'arrive bientôt)\b/u.test(
      normalize(previous.incoming),
    );
  if (!planned) return reply;
  if (
    /^(?:(?:oui|bien sûr|ok|d'accord)[,.! ]+)?(?:j'y suis|je suis arrivé(?:e)?|je suis déjà là|je suis sur place)[.! ]*$/u.test(
      normalize(reply),
    )
  )
    return "Je te rejoins, je te préviens quand j'arrive.";
  return reply;
}

export function explicitMeetingCancellation(
  outgoing: string,
  incoming: string,
) {
  const cancelled =
    /^(?:j'annule (?:le|notre) rendez-vous|annulons (?:le|notre) rendez-vous)[.! ]*$/u;
  const agreed = /^(?:oui|ok|d'accord|bien sûr|ça marche)[.! ]*$/u;
  return (
    cancelled.test(normalize(outgoing)) && agreed.test(normalize(incoming))
  );
}
