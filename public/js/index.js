// Home page: greeting for a registered team and live statistics from the API.

const team = localStorage.getItem("teamName");

$(function () {
  // If there is already a team, we greet it instead of showing the registration button.
  if (team) {
    $("#greeting").text("Welcome back, " + team + "! Continue with the challenges.").removeClass("d-none");
    $("#register-button").hide();
  }

  // The statistics are calculated from the scoreboard endpoint.
  // If the server is not reachable, the "–" signs stay.
  $.getJSON(API_BASE + "/api/scoreboard").done(function (data) {
    $("#stat-teams").text(data.teams.length);
    $("#stat-challenges").text(data.total);

    // The list is already sorted, so the first team with points is the leader.
    const leader = data.teams.find((t) => t.points > 0);
    $("#stat-leader").text(leader ? leader.name : "nobody yet");
  });
});
