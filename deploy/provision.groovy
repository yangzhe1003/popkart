// Run once during controller startup or interactively in the administrative Script Console.
// The handoff file is project-specific and accessible only to Jenkins and the SSH account.
import hudson.model.FreeStyleProject
import hudson.model.Item
import hudson.model.User
import hudson.security.AuthorizationMatrixProperty
import hudson.security.HudsonPrivateSecurityRealm
import hudson.security.ProjectMatrixAuthorizationStrategy
import jenkins.model.Jenkins
import jenkins.security.ApiTokenProperty
import org.jenkinsci.plugins.matrixauth.AuthorizationType
import org.jenkinsci.plugins.matrixauth.PermissionEntry
import java.nio.file.Files

def root = new File('/home/yangzhe/services/popkart')
def name = 'popkart'
def userId = name + '-actions'
def controller = Jenkins.get()
controller.checkPermission(Jenkins.ADMINISTER)
def realm = controller.securityRealm
def strategy = controller.authorizationStrategy
assert realm instanceof HudsonPrivateSecurityRealm
assert strategy instanceof ProjectMatrixAuthorizationStrategy

def config = new File(root, 'deploy/job.xml')
def handoff = new File(root, 'setup/trigger-token').toPath()
if (!Files.exists(handoff)) return
assert Files.isRegularFile(handoff) && Files.isWritable(handoff)
assert !Files.isSymbolicLink(handoff)
if (Files.size(handoff) > 0L) { println 'Project trigger already prepared.'; return }
def job = controller.getItem(name)
if (job == null) {
    job = config.withInputStream { controller.createProjectFromXML(name, it) }
}
assert job instanceof FreeStyleProject
assert job.description == 'Deploy the Popkart static site from a GitHub Actions archive.'
def trigger = User.getById(userId, false)
if (trigger == null) {
    trigger = realm.createAccount(userId, UUID.randomUUID().toString() + UUID.randomUUID().toString())
}
def principal = new PermissionEntry(AuthorizationType.USER, userId)
def access = job.getProperty(AuthorizationMatrixProperty) ?: new AuthorizationMatrixProperty()
access.add(Item.READ, principal)
access.add(Item.BUILD, principal)
job.addProperty(access)
strategy.add(Jenkins.READ, principal)
job.save()
controller.save()
def property = trigger.getProperty(ApiTokenProperty)
def token = property.generateNewToken('Popkart GitHub Actions')
trigger.save()
Files.writeString(handoff, token.plainValue)
println 'Created the project trigger credential. Complete the GitHub secret handoff on the host.'
