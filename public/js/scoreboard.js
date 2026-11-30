// Scoreboard: fetching the rows from the API and filling the table with jQuery.

// The name of our own team (if any), so that we can highlight its row.
const ownTeam = localStorage.getItem("teamName");

// The first three places get a medal instead of the rank number.
const MEDALS = ["🥇", "🥈", "🥉"];

// Create one table row (<tr>) from the data of one team.
function createRow(team, totalChallenges) {
  const $row = $("<tr>");
  if (team.name === ownTeam) {
    $row.addClass("own-team");
  }

  // Only a team with points gets a medal.
  const rank = team.points > 0 && team.rank <= 3 ? MEDALS[team.rank - 1] : team.rank + ".";

  // Team color: a small colored circle before the name; the color is set by .css().
  const $color = $("<span>").addClass("team-color-dot").css("background-color", team.color);

  const lastSolve = team.lastSolve ? new Date(team.lastSolve).toLocaleString("en-GB") : "–";

  $row.append(
    $("<td>").addClass("rank").text(rank),
    $("<td>").append($color, $("<span>").text(team.name)),
    $("<td>").addClass("points text-end").text(team.points),
    $("<td>").addClass("text-center").text(team.solvedCount + " / " + totalChallenges),
    $("<td>").text(lastSolve)
  );
  return $row;
}

// Fetch the scoreboard and reload the tbody.
function loadScoreboard() {
  $.getJSON(API_BASE + "/api/scoreboard")
    .done(function (data) {
      const $tbody = $("#scoreboard tbody");
      $tbody.empty(); // delete the old rows

      if (data.teams.length === 0) {
        $tbody.append(
          $("<tr>").append(
            $("<td>").attr("colspan", 5).addClass("text-center text-secondary").text("No team has registered yet.")
          )
        );
      }

      for (const team of data.teams) {
        $tbody.append(createRow(team, data.total));
      }

      $("#updated").text(new Date().toLocaleTimeString("en-GB"));
      $("#load-error").addClass("d-none");
    })
    .fail(function () {
      $("#load-error").text("The scoreboard cannot be loaded: the server is not reachable.").removeClass("d-none");
    });
}

$(function () {
  loadScoreboard();
  // Automatic refresh every 30 seconds (30,000 ms)
  setInterval(loadScoreboard, 30000);
});
