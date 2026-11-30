// Challenges page: loading the challenge cards from the API and submitting flags.

// The name of the team that the registration saved to localStorage. If there is none, null.
// (let, because if the team no longer exists on the server, we set it to null.)
let team = localStorage.getItem("teamName");

// A different Bootstrap badge color for each category
const CATEGORY_COLORS = {
  "Coding": "text-bg-info",
  "Cryptography": "text-bg-warning",
  "Web": "text-bg-primary",
  "Recon": "text-bg-danger",
};

// The team's current score (the sum of the points of the solved challenges)
let score = 0;

// ---------- Creating the cards ----------

// Build one challenge card with jQuery, from new HTML elements.
// Texts are inserted with .text(), so any HTML code in them does not run (protection against XSS).
function createCard(challenge) {
  const $header = $("<div>").addClass("d-flex justify-content-between align-items-center mb-2").append(
    $("<span>").addClass("badge " + (CATEGORY_COLORS[challenge.category] || "text-bg-secondary")).text(challenge.category),
    $("<span>").addClass("points").text(challenge.points + " points")
  );

  // The "Solved" badge is hidden at first and appears when the challenge is solved.
  const $title = $("<h2>").addClass("h5 card-title").text(challenge.title + " ").append(
    $("<span>").addClass("badge text-bg-success solved-badge").text("✓ Solved").hide()
  );

  const $description = $("<p>").addClass("card-text").text(challenge.description);

  // The flag submission form: an input field and a button in a Bootstrap input group
  const $form = $("<form>").addClass("flag-form mt-auto").append(
    $("<div>").addClass("input-group").append(
      $("<input>").attr({ type: "text", placeholder: "CTF{...}", "aria-label": "Flag" }).addClass("form-control flag-input"),
      $("<button>").attr("type", "submit").addClass("btn btn-ctf").text("Submit")
    )
  );

  // The "Correct!" / "Wrong flag" feedback goes here
  const $feedback = $("<div>").addClass("feedback mt-2");

  // The card stores the challenge identifier in a data-id attribute (needed when submitting).
  const $card = $("<div>")
    .addClass("card ctf-card challenge-card h-100")
    .attr("data-id", challenge.id)
    .append(
      $("<div>").addClass("card-body d-flex flex-column").append($header, $title, $description, $form, $feedback)
    );

  // In the Bootstrap grid every card goes into one column (col).
  return $("<div>").addClass("col").append($card);
}

// Put the card into the solved state. The animation is needed only for a fresh solve,
// not on page load (for a challenge solved earlier).
function markSolved($card, animated) {
  $card.addClass("solved");

  if (animated) {
    $card.find(".flag-form").slideUp(400);
    $card.find(".solved-badge").fadeIn(600);
    // CSS animation (flash); at the end we remove the class so it can be started again.
    $card.addClass("flash").one("animationend", function () {
      $card.removeClass("flash");
    });
  } else {
    $card.find(".flag-form").hide();
    $card.find(".solved-badge").show();
  }
}

// Show feedback at the bottom of the card: green if correct, red if wrong.
function showFeedback($card, message, correct) {
  $card
    .find(".feedback")
    .text(message)
    .toggleClass("correct", correct)
    .toggleClass("error-message", !correct);
}

// On a wrong submission the card shakes (CSS animation).
function shake($card) {
  $card.addClass("shake").one("animationend", function () {
    $card.removeClass("shake");
  });
}

// ---------- Loading ----------

function loadChallenges() {
  // If there is a team, we also send its name, so the server marks the solved challenges.
  // encodeURIComponent turns accents and spaces into a URL-safe form too.
  let url = API_BASE + "/api/challenges";
  if (team) {
    url += "?team=" + encodeURIComponent(team);
  }

  $.getJSON(url)
    .done(function (challenges) {
      $("#loading").remove();

      for (const challenge of challenges) {
        const $column = createCard(challenge);
        $("#challenges").append($column);

        if (challenge.solved) {
          markSolved($column.find(".challenge-card"), false);
          score += challenge.points;
        }
      }
      $("#score").text(score);

      // Without a team, submitting is disabled.
      if (!team) {
        $(".flag-form input, .flag-form button").prop("disabled", true);
      }
    })
    .fail(function () {
      $("#loading").remove();
      $("#load-error").text("The challenges cannot be loaded: the server is not reachable.").removeClass("d-none");
    });
}

// ---------- Event handlers ----------

// Show the team's data, or the registration/login bar if there is no team
function showHeader() {
  if (team) {
    $("#team-name").text(team);
    $("#team-info").removeClass("d-none");
  } else {
    $("#no-team").removeClass("d-none");
  }
}

$(function () {
  if (team) {
    // Does the stored team still exist on the server? (E.g. not after teams.json was
    // deleted or after npm run demo.) If not, we forget the name.
    $.getJSON(API_BASE + "/api/teams/" + encodeURIComponent(team))
      .fail(function (xhr) {
        // Only a 404 means that there is no such team; if the server is not
        // reachable, we keep the name.
        if (xhr.status === 404) {
          localStorage.removeItem("teamName");
          team = null;
          $("#login-error").text("The team you used before no longer exists. Please register again!");
        }
      })
      .always(function () {
        showHeader();
        loadChallenges();
      });
  } else {
    showHeader();
    loadChallenges();
  }

  // Log out: delete the team name from the browser, then reload the page.
  // The team can log back in below at any time.
  $("#logout").on("click", function () {
    localStorage.removeItem("teamName");
    location.reload();
  });

  // Log in with an existing team (e.g. after logging out or from another browser).
  // There is no password: the server only tells whether a team with this name exists.
  $("#login-form").on("submit", function (event) {
    event.preventDefault();

    const name = $("#login-name").val().trim();
    if (name === "") {
      $("#login-error").text("Enter the team name.");
      return;
    }

    $.getJSON(API_BASE + "/api/teams/" + encodeURIComponent(name))
      .done(function (data) {
        // The server returns the exact spelling (e.g. "bit bandits" → "Bit Bandits").
        localStorage.setItem("teamName", data.name);
        location.reload();
      })
      .fail(function (xhr) {
        $("#login-error").text(xhr.status === 404 ? "There is no team with this name." : "The server is not reachable.");
      });
  });

  // Flag submission. The cards are created later than this code runs, so the
  // event is attached to the already existing parent (#challenges), and it handles the
  // submit events coming from the ".flag-form" elements (event delegation).
  $("#challenges").on("submit", ".flag-form", function (event) {
    event.preventDefault();

    const $form = $(this);
    const $card = $form.closest(".challenge-card");
    const $button = $form.find("button");
    const flag = $form.find("input").val().trim();

    if (flag === "") {
      showFeedback($card, "Enter the flag.", false);
      shake($card);
      return;
    }

    $button.prop("disabled", true);

    $.ajax({
      url: API_BASE + "/api/submit",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify({ team: team, challengeId: $card.data("id"), flag: flag }),
    })
      .done(function (response) {
        if (response.correct) {
          showFeedback($card, response.message, true);
          if (!response.alreadySolved) {
            score += response.points;
            $("#score").text(score);
          }
          markSolved($card, true);
        } else {
          showFeedback($card, response.message, false);
          shake($card);
        }
      })
      .fail(function (xhr) {
        // E.g. 404, if the team stored in the browser no longer exists on the server
        const message = (xhr.responseJSON && xhr.responseJSON.error) || "The server is not reachable.";
        showFeedback($card, message, false);
      })
      .always(function () {
        $button.prop("disabled", false);
      });
  });
});
