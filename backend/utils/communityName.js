const { RegExpMatcher, englishDataset, englishRecommendedTransformers } = require("obscenity");

const profanity = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

const abusiveWords = /(?:^|[^\p{L}\p{M}])(?:idiots?|morons?|scumbags?|chuti(?:ya|ye|yaa)|madar\s*chod|behen\s*chod|bhen\s*chod|चूतिया|मादरचोद|बहनचोद)(?![\p{L}\p{M}])/iu;

function validateCommunityName(input) {
  const name = typeof input === "string" ? input.trim().replace(/\s+/gu, " ") : "";
  if (!name || name.length > 100) return { error: "Enter a community name between 1 and 100 characters." };

  const normalized = name.normalize("NFKC").replace(/\p{Cf}/gu, "");
  if (!/[\p{L}\p{N}]/u.test(normalized) || /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name)) {
    return { error: "Use a readable community name with at least one letter or number." };
  }
  if (profanity.hasMatch(normalized) || abusiveWords.test(normalized)) {
    return { error: "Choose a respectful community name without slurs or abusive language." };
  }
  return { name };
}

module.exports = { validateCommunityName };
